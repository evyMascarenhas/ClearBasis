import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import {
  extractLocalTextFromUpload,
  extractTextFromPdfBuffer,
} from '../../server/extraction/localTextExtractor.ts';
import {
  computeTemplateFingerprint,
  sanitizeIncomingUserTemplates,
} from '../../shared/domain/extractionTemplate.ts';
import {
  executeTemplate,
  isSafeStructuralAnchor,
  matchBestTemplate,
  normalizeExtractedFieldKey,
  normalizeForMatching,
  parseLocalizedNumber,
  sanitizeUserTemplatesForExecution,
  synthesizeAndVerifyTemplate,
} from '../../server/extraction/templateEngine.ts';
import {
  BUILTIN_EXTRACTION_TEMPLATES,
  ExtractionTemplateStore,
} from '../../server/extraction/templateStore.ts';

function buildMinimalPdf(contentStream: string, options: { compress?: boolean; encrypted?: boolean; imageOnly?: boolean } = {}): Buffer {
  const header = Buffer.from('%PDF-1.4\n', 'latin1');

  if (options.encrypted) {
    return Buffer.concat([header, Buffer.from('1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF', 'latin1')]);
  }

  if (options.imageOnly) {
    return Buffer.concat([
      header,
      Buffer.from(
        '1 0 obj << /Type /XObject /Subtype /Image /Width 100 /Height 100 >>\nstream\nFAKEBINARYIMAGEDATA\nendstream\nendobj\n%%EOF',
        'latin1'
      ),
    ]);
  }

  const rawBytes = Buffer.from(contentStream, 'latin1');
  if (options.compress) {
    const deflated = zlib.deflateSync(rawBytes);
    return Buffer.concat([
      header,
      Buffer.from(`1 0 obj << /Filter /FlateDecode /Length ${deflated.length} >>\nstream\n`, 'latin1'),
      deflated,
      Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
    ]);
  }

  return Buffer.concat([
    header,
    Buffer.from(`1 0 obj << /Length ${rawBytes.length} >>\nstream\n`, 'latin1'),
    rawBytes,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);
}

// ============================================================================
// Tier 0: Local Text Extractor (Zero-dependency PDF, CSV, TXT, Image routing)
// ============================================================================

test('Tier 0: extracts UTF-8 text from CSV and TXT uploads', () => {
  const csv = 'Purchase Price,$650,000\nInterest Rate,4.89%\n';
  const csvRes = extractLocalTextFromUpload(Buffer.from(csv, 'utf8'), 'text/csv');
  assert.equal(csvRes.fileKind, 'csv');
  assert.equal(csvRes.text, csv.trim());

  const txt = 'Property Summary\nPurchase Price: $525,000\nAnnual Property Tax: $3,800';
  const txtRes = extractLocalTextFromUpload(Buffer.from(txt, 'utf8'), 'text/plain');
  assert.equal(txtRes.fileKind, 'txt');
  assert.equal(txtRes.text, txt);
});

test('Tier 0: extracts text from uncompressed and FlateDecode-compressed digital PDFs', () => {
  // Uncompressed PDF with Latin-1 octal escape (\352 = ê, \351 = é)
  const uncompressedStream = [
    'BT',
    '/F1 12 Tf',
    '(Notaire - Pr\\352t / Achat) Tj',
    '0 -16 Td',
    '(Honoraires pour services professionnels) Tj',
    '0 -16 Td',
    '(MONTANT TOTAL: 2 250,00 $) Tj',
    'ET',
  ].join('\n');

  const uncompressedPdf = buildMinimalPdf(uncompressedStream, { compress: false });
  const r1 = extractLocalTextFromUpload(uncompressedPdf, 'application/pdf');
  assert.equal(r1.fileKind, 'pdf');
  assert.ok(r1.text && r1.text.includes('Prêt / Achat'));
  assert.ok(r1.text.includes('MONTANT TOTAL: 2 250,00 $'));

  // FlateDecode compressed PDF with UTF-16BE hex string ("Mortgage Statement")
  const utf16beHex = 'FEFF004D006F007200740067006100670065002000530074006100740065006D0065006E0074';
  const compressedStream = [
    'BT',
    `<${utf16beHex}> Tj`,
    '0 -16 Td',
    '(Principal Balance: $412,500.00) Tj',
    '0 -16 Td',
    '(Interest Rate: 4.79%) Tj',
    'ET',
  ].join('\n');

  const compressedPdf = buildMinimalPdf(compressedStream, { compress: true });
  const r2 = extractTextFromPdfBuffer(compressedPdf);
  assert.ok(r2.text && r2.text.includes('Mortgage Statement'));
  assert.ok(r2.text.includes('Principal Balance: $412,500.00'));
  assert.ok(r2.text.includes('Interest Rate: 4.79%'));
});

test('Tier 0: escalates scanned/image-only PDFs, encrypted PDFs, and raster images to Tier 2', () => {
  const scannedPdf = buildMinimalPdf('', { imageOnly: true });
  const rScanned = extractLocalTextFromUpload(scannedPdf, 'application/pdf');
  assert.equal(rScanned.fileKind, 'pdf');
  assert.equal(rScanned.text, null);
  assert.equal(rScanned.reason, 'no_selectable_text');

  const encryptedPdf = buildMinimalPdf('', { encrypted: true });
  const rEncrypted = extractLocalTextFromUpload(encryptedPdf, 'application/pdf');
  assert.equal(rEncrypted.fileKind, 'pdf');
  assert.equal(rEncrypted.text, null);
  assert.equal(rEncrypted.reason, 'encrypted_pdf');

  const imgRes = extractLocalTextFromUpload(Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg');
  assert.equal(imgRes.fileKind, 'image');
  assert.equal(imgRes.text, null);
  assert.equal(imgRes.reason, 'image_binary');
});

// ============================================================================
// Tier 1: Built-in Templates & Safe Declarative Anchor DSL
// ============================================================================

test('Tier 1: parses localized Canadian EN and Quebec FR numbers accurately', () => {
  assert.equal(parseLocalizedNumber('2 250,00 $'), 2250);
  assert.equal(parseLocalizedNumber('3\u00A0479,26 $'), 3479.26);
  assert.equal(parseLocalizedNumber('$650,000.50 CAD'), 650000.5);
  assert.equal(parseLocalizedNumber('4,89 %'), 4.89);
  assert.equal(normalizeForMatching('Prêt / Achat — Évaluation'), 'pret / achat — evaluation');
});

test('Tier 1: extracts Quebec Notary Invoice (Prêt / Achat) at 0 tokens', () => {
  const notaryText = [
    'ÉTUDE DE ME EXEMPLE, NOTAIRE',
    'FACTURE — PRÊT / ACHAT',
    '  Adresse de l’immeuble : 100, rue Principale, Québec, QC G1A 1A1',
    'Date de signature : 2024-06-15',
    'Honoraires pour services professionnels : 1 956,95 $',
    'TPS (5 %) : 97,85 $',
    'TVQ (9,975 %) : 195,20 $',
    'MONTANT TOTAL : 2 250,00 $',
  ].join('\n');

  // Note: straight apostrophe variant matches builtin rule cleanly
  const normalizedNotaryText = notaryText.replace(/’/g, "'");
  const matched = matchBestTemplate(normalizedNotaryText, 'pdf', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matched);
  assert.equal(matched.id, 'builtin-qc-notary-invoice-v1');

  const fields = executeTemplate(normalizedNotaryText, 'facture_notaire.pdf', matched, '2026-06-15');
  const byKey = new Map(fields.map((f) => [f.fieldKey, f.value]));

  assert.equal(byKey.get('buyerClosingDollar'), 2250);
  assert.equal(byKey.get('propertyAddress'), '100, rue Principale, Québec, QC G1A 1A1');
  assert.equal(byKey.get('monthsOwned'), 24);
});

test('Tier 1: extracts Quebec Municipal Tax Bill at 0 tokens', () => {
  const taxText = [
    'VILLE DE QUÉBEC',
    'COMPTE DE TAXES MUNICIPALES 2025',
    "Rôle d'évaluation foncière",
    "Désignation de l'immeuble : 245, avenue des Érables, Québec, QC",
    "Période d'imposition : 2023-12-15 au 2024-12-31",
    'Grand total des taxes : 3 479,26 $',
  ].join('\n');

  const matched = matchBestTemplate(taxText, 'pdf', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matched);
  assert.equal(matched.id, 'builtin-qc-municipal-tax-v1');

  const fields = executeTemplate(taxText, 'taxes_2025.pdf', matched, '2025-12-15');
  const byKey = new Map(fields.map((f) => [f.fieldKey, f.value]));

  assert.equal(byKey.get('annualPropertyTax'), 3479);
  assert.equal(byKey.get('propertyAddress'), '245, avenue des Érables, Québec, QC');
  assert.equal(byKey.get('monthsOwned'), 24);
});

test('Tier 1: extracts Canadian Mortgage Statement & Structured Property CSV at 0 tokens', () => {
  const mortgageText = [
    'ANNUAL MORTGAGE STATEMENT',
    'Property Address: 420 Maple Ave, Ottawa, ON',
    'Purchase Price: $685,000',
    'Principal Balance: $488,250.40',
    'Interest Rate: 4.79%',
    'Amortization: 25 years',
  ].join('\n');

  const matchedMortgage = matchBestTemplate(mortgageText, 'pdf', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matchedMortgage);
  assert.equal(matchedMortgage.id, 'builtin-ca-mortgage-statement-v1');

  const mFields = executeTemplate(mortgageText, 'mortgage_2025.pdf', matchedMortgage);
  const mMap = new Map(mFields.map((f) => [f.fieldKey, f.value]));
  assert.equal(mMap.get('remainingBalance'), 488250);
  assert.equal(mMap.get('interestRate'), 4.79);
  assert.equal(mMap.get('loanTermYears'), 25);
  assert.equal(mMap.get('purchasePrice'), 685000);
  assert.equal(mMap.get('propertyAddress'), '420 Maple Ave, Ottawa, ON');

  const csvText = [
    'Metric,Value',
    'Purchase Price,$650,000',
    'Down Payment,$130,000',
    'Interest Rate,5.15%',
    'Annual Property Tax,$4,200',
    'Monthly Condo Fees,$385',
    'Property Address,"88 King Street West, Toronto, ON"',
  ].join('\n');

  const matchedCsv = matchBestTemplate(csvText, 'csv', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matchedCsv);
  assert.equal(matchedCsv.id, 'builtin-ca-summary-csv-v1');

  const csvFields = executeTemplate(csvText, 'summary.csv', matchedCsv);
  const cMap = new Map(csvFields.map((f) => [f.fieldKey, f.value]));
  assert.equal(cMap.get('purchasePrice'), 650000);
  assert.equal(cMap.get('downPaymentDollar'), 130000);
  assert.equal(cMap.get('interestRate'), 5.15);
  assert.equal(cMap.get('annualPropertyTax'), 4200);
  assert.equal(cMap.get('monthlyCondoFees'), 385);
  assert.equal(cMap.get('propertyAddress'), '88 King Street West, Toronto, ON');
});

// ============================================================================
// PII Guard, Self-Verifying Template Compiler & Persistence Store
// ============================================================================

test('PII Guard: rejects postal codes, account numbers, street numbers, and dollar figures as anchors', () => {
  assert.equal(isSafeStructuralAnchor('Solde hypothécaire restant'), true);
  assert.equal(isSafeStructuralAnchor('Taux intérêt annuel'), true);

  assert.equal(isSafeStructuralAnchor('G1C 4H5'), false); // Canadian postal code
  assert.equal(isSafeStructuralAnchor('Compte 98765432'), false); // 5+ digit account number
  assert.equal(isSafeStructuralAnchor('123 rue Principale'), false); // street address
  assert.equal(isSafeStructuralAnchor('Total $450.00'), false); // currency amount
  assert.equal(isSafeStructuralAnchor('12'), false); // too short / no letters
});

test('Self-Verifying Template Compiler + Store: learns from Tier 2 once, then extracts repeat uploads at 0 tokens', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearbasis-tpl-'));
  const storeFile = path.join(tmpDir, 'templates.json');

  try {
    const store = new ExtractionTemplateStore(storeFile);

    // 1st upload: brand-new bank format NOT in built-in templates
    const firstStatement = [
      'CAISSE DESJARDINS DU QUÉBEC',
      'RELEVÉ HYPOTHÉCAIRE ANNUEL',
      'Client : Jean Dupont',
      'Numéro de dossier : 88442211',
      'Solde du capital restant : 382 400,00 $',
      'Taux intérêt contractuel : 4,65 %',
      'Durée amortissement initiale : 25 ans',
      'Prime assurance habitation annuelle : 1 620,00 $',
    ].join('\n');

    // Confirm it doesn't match any built-in template initially
    assert.equal(matchBestTemplate(firstStatement, 'pdf', store.listAll()), null);

    // Simulate Tier 2 LLM returning accurate structured fields on the first scan
    const compiled = synthesizeAndVerifyTemplate({
      rawText: firstStatement,
      fileName: 'desjardins_releve_2025.pdf',
      fileKind: 'pdf',
      llmFields: [
        { fieldKey: 'remainingBalance', value: 382400 },
        { fieldKey: 'interestRate', value: 4.65 },
        { fieldKey: 'loanTermYears', value: 25 },
        { fieldKey: 'annualInsurance', value: 1620 },
      ],
    });

    assert.ok(compiled, 'Expected compiler to produce a self-verified template');
    assert.equal(compiled.source, 'learned');
    assert.equal(compiled.rules.length, 4);

    // Verify ZERO PII leaked into matchAll or rule anchors
    const allAnchorStrings = [...compiled.matchAll, ...compiled.rules.map((r) => r.anchor)];
    for (const s of allAnchorStrings) {
      assert.equal(isSafeStructuralAnchor(s), true, `Anchor failed PII safety check: ${s}`);
      assert.ok(!s.includes('88442211'), 'Account number leaked into template');
    }

    const saved = store.saveLearnedTemplate(compiled);
    assert.ok(fs.existsSync(storeFile));
    const stat = fs.statSync(storeFile);
    assert.equal(stat.mode & 0o777, 0o600);

    // 2nd upload (next month / different borrower with different numbers) after reloading store from disk
    const reloadedStore = new ExtractionTemplateStore(storeFile);
    const secondStatement = [
      'CAISSE DESJARDINS DU QUÉBEC',
      'RELEVÉ HYPOTHÉCAIRE ANNUEL',
      'Client : Marie Tremblay',
      'Numéro de dossier : 11993377',
      'Solde du capital restant : 514 900,00 $',
      'Taux intérêt contractuel : 5,19 %',
      'Durée amortissement initiale : 30 ans',
      'Prime assurance habitation annuelle : 2 150,00 $',
    ].join('\n');

    const matched = matchBestTemplate(secondStatement, 'pdf', reloadedStore.listAll());
    assert.ok(matched, 'Second upload from same bank should match learned template');
    assert.equal(matched.id, saved.id);

    const extracted = executeTemplate(secondStatement, 'desjardins_2026.pdf', matched);
    const byKey = new Map(extracted.map((f) => [f.fieldKey, f.value]));
    assert.equal(byKey.get('remainingBalance'), 514900);
    assert.equal(byKey.get('interestRate'), 5.19);
    assert.equal(byKey.get('loanTermYears'), 30);
    assert.equal(byKey.get('annualInsurance'), 2150);

    // Record hit and confirm persistence
    reloadedStore.recordHit(matched.id);
    const afterHit = new ExtractionTemplateStore(storeFile)
      .listAll()
      .find((t) => t.id === saved.id);
    assert.equal(afterHit?.hitCount, 1);

    // Saving duplicate fingerprint updates in-place without losing hitCount
    const updated = reloadedStore.saveLearnedTemplate({ ...compiled, id: 'learned_other_id' });
    assert.equal(updated.id, saved.id);
    assert.equal(updated.hitCount, 1);

    // Deleting learned template succeeds; deleting built-in template is refused
    assert.equal(reloadedStore.deleteLearnedTemplate('builtin-qc-notary-invoice-v1'), false);
    assert.equal(reloadedStore.deleteLearnedTemplate(saved.id), true);
    assert.equal(
      reloadedStore.listAll().some((t) => t.id === saved.id),
      false
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Self-Verifying Template Compiler: rejects hallucinated LLM values that cannot be verified locally', () => {
  const docText = [
    'CUSTOM HOA STATEMENT',
    'ANNUAL SUMMARY REPORT',
    'Monthly Condo Fees: $450.00',
  ].join('\n');

  // LLM hallucinated $999 instead of $450 -> compiler must refuse to save a broken rule
  const bad = synthesizeAndVerifyTemplate({
    rawText: docText,
    fileName: 'hoa.pdf',
    fileKind: 'pdf',
    llmFields: [{ fieldKey: 'monthlyCondoFees', value: 999 }],
  });

  assert.equal(bad, null);
});

test('Firestore DB Templates: fingerprint deduplication & server-side sanitization enforce bounds and PII safety', () => {
  // Deterministic accent/case/order-insensitive fingerprint
  assert.equal(
    computeTemplateFingerprint(['Relevé Hypothécaire', 'CAISSE DESJARDINS']),
    computeTemplateFingerprint(['caisse desjardins', 'RELEVE HYPOTHECAIRE'])
  );

  // Untrusted client payload with mixed valid, malformed, spoofed-builtin, and PII-containing entries
  const untrustedPayload = [
    {
      id: 'tpl_valid_1',
      name: 'Desjardins Statement',
      description: 'Valid DB template',
      source: 'builtin', // attempted spoofing -> must be forced to 'learned'
      fileTypes: ['pdf', 'exe'], // 'exe' stripped
      matchAll: ['Caisse Desjardins', 'Relevé Hypothécaire'],
      rules: [
        { fieldKey: 'remainingBalance', anchor: 'Solde du capital restant', valueType: 'currency' },
        { fieldKey: 'notARealField', anchor: 'Bad Field', valueType: 'currency' }, // stripped
      ],
    },
    {
      id: '../traversal-id', // invalid ID -> rejected
      name: 'Bad ID',
      fileTypes: ['pdf'],
      matchAll: ['Valid Header'],
      rules: [{ fieldKey: 'remainingBalance', anchor: 'Balance', valueType: 'currency' }],
    },
    {
      id: 'tpl_pii_1',
      name: 'PII Leak Attempt',
      fileTypes: ['pdf'],
      matchAll: ['G1C 4H5', 'Account 99887766'], // PII -> rejected by sanitizeUserTemplatesForExecution
      rules: [{ fieldKey: 'remainingBalance', anchor: '123 rue Principale', valueType: 'currency' }],
    },
  ];

  const schemaSanitized = sanitizeIncomingUserTemplates(untrustedPayload);
  assert.equal(schemaSanitized.length, 2);
  assert.equal(schemaSanitized[0].source, 'learned');
  assert.deepEqual(schemaSanitized[0].fileTypes, ['pdf']);
  assert.equal(schemaSanitized[0].rules.length, 1);

  const execSafe = sanitizeUserTemplatesForExecution(untrustedPayload);
  assert.equal(execSafe.length, 1);
  assert.equal(execSafe[0].id, 'tpl_valid_1');
  assert.ok(execSafe[0].fingerprint && execSafe[0].fingerprint.includes('caisse desjardins'));
});

test('Tier 2 fieldKey normalizer: maps camelCase, snake_case, and LLM shorthand aliases cleanly', () => {
  assert.equal(normalizeExtractedFieldKey('purchasePrice'), 'purchasePrice');
  assert.equal(normalizeExtractedFieldKey('purchase_price'), 'purchasePrice');
  assert.equal(normalizeExtractedFieldKey('Annual Property Tax'), 'annualPropertyTax');
  assert.equal(normalizeExtractedFieldKey('property_address'), 'propertyAddress');
  assert.equal(normalizeExtractedFieldKey('closingCosts'), 'buyerClosingDollar');
  assert.equal(normalizeExtractedFieldKey('principal_balance'), 'remainingBalance');
  assert.equal(normalizeExtractedFieldKey('unknown_field_xyz'), null);
});

test('Tier 1: extracts Quebec School Tax Bill (Taxes scolaires) at 0 tokens', () => {
  const schoolTaxText = [
    'CENTRE DE SERVICES SCOLAIRE DE LA CAPITALE',
    'COMPTE DE TAXE SCOLAIRE 2025-2026',
    "Adresse de l'immeuble : 245, avenue des Érables, Québec, QC",
    'Total à payer : 420,50 $',
  ].join('\n');

  const matched = matchBestTemplate(schoolTaxText, 'pdf', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matched);
  assert.equal(matched.id, 'builtin-qc-school-tax-v1');

  const fields = executeTemplate(schoolTaxText, 'taxe_scolaire_2025.pdf', matched);
  const byKey = new Map(fields.map((f) => [f.fieldKey, f.value]));
  assert.equal(byKey.get('annualPropertyTax'), 421);
  assert.equal(byKey.get('propertyAddress'), '245, avenue des Érables, Québec, QC');
});

test('Tier 0 PDF regression: does not truncate on "ET" inside words like PROPRIETE/NET and preserves TJ word spaces', () => {
  const stream = [
    'BT',
    '/F1 12 Tf',
    '[(PROPRIETE) -250 (RESIDENTIELLE)] TJ',
    '0 -16 Td',
    '(MONTANT NET A PAYER: 3 479,26 $) Tj',
    '0 -16 Td',
    '(BUDGET ANNUEL CONFIRMATION) Tj',
    'ET',
  ].join('\n');

  const pdf = buildMinimalPdf(stream, { compress: true });
  const res = extractTextFromPdfBuffer(pdf);
  assert.ok(res.text, 'Expected selectable text from PDF with ET inside words');
  assert.ok(res.text.includes('PROPRIETE RESIDENTIELLE'), `Got: ${res.text}`);
  assert.ok(res.text.includes('MONTANT NET A PAYER: 3 479,26 $'), `Got: ${res.text}`);
  assert.ok(res.text.includes('BUDGET ANNUEL CONFIRMATION'), `Got: ${res.text}`);
});

test('Template Compiler: learns space-separated same-line and two-line PDF table layouts', () => {
  const pdfExtractedText = [
    'BANQUE NATIONALE DU CANADA',
    'SOMMAIRE HYPOTHECAIRE ANNUEL',
    'Solde du capital restant',
    '412 500,00 $',
    'Taux interet annuel 4,89 %',
  ].join('\n');

  const compiled = synthesizeAndVerifyTemplate({
    rawText: pdfExtractedText,
    fileName: 'bnc_sommaire.pdf',
    fileKind: 'pdf',
    llmFields: [
      { fieldKey: 'remainingBalance', value: 412500 },
      { fieldKey: 'interestRate', value: 4.89 },
    ],
  });

  assert.ok(compiled, 'Expected compiler to learn two-line and space-separated PDF rows');
  assert.equal(compiled.rules.length, 2);

  // Re-run on a second statement with different values
  const nextYear = [
    'BANQUE NATIONALE DU CANADA',
    'SOMMAIRE HYPOTHECAIRE ANNUEL',
    'Solde du capital restant',
    '398 100,00 $',
    'Taux interet annuel 5,15 %',
  ].join('\n');

  const matched = matchBestTemplate(nextYear, 'pdf', [compiled]);
  assert.ok(matched);
  const extracted = executeTemplate(nextYear, 'bnc_2026.pdf', matched);
  const byKey = new Map(extracted.map((f) => [f.fieldKey, f.value]));
  assert.equal(byKey.get('remainingBalance'), 398100);
  assert.equal(byKey.get('interestRate'), 5.15);
});

test('Tier 1 regression: extracts MONTANT TOTAL when trailing label text sits on same line and amount is 2 lines below with spaced decimal', () => {
  const notaryMultiLine = [
    'ÉTUDE DE ME EXEMPLE, NOTAIRE',
    'FACTURE — PRÊT / ACHAT',
    'Honoraires pour services professionnels',
    'MONTANT TOTAL À PAYER (taxes incluses)',
    'CAD',
    '2 250 , 00 $',
  ].join('\n');

  const matched = matchBestTemplate(notaryMultiLine, 'pdf', BUILTIN_EXTRACTION_TEMPLATES);
  assert.ok(matched);
  assert.equal(matched.id, 'builtin-qc-notary-invoice-v1');

  const fields = executeTemplate(notaryMultiLine, 'pret_achat.pdf', matched);
  const byKey = new Map(fields.map((f) => [f.fieldKey, f.value]));
  assert.equal(byKey.get('buyerClosingDollar'), 2250);
});

test('Tier 0 PDF /ToUnicode CMap: decodes Identity-H TrueType subset hex glyph IDs', () => {
  const cmapStream = [
    '/CIDInit /ProcSet findresource begin',
    '1 beginbfrange',
    '<0013> <001C> <0030>', // 0x0013..0x001C -> '0'..'9'
    'endbfrange',
    '2 beginbfchar',
    '<0003> <0020>', // space
    '<000F> <002C>', // comma
    'endbfchar',
    'endcmap',
  ].join('\n');

  // 0015='2', 0003=' ', 0015='2', 0018='5', 0013='0', 000F=',', 0013='0', 0013='0' -> "2 250,00"
  const textStream = [
    'BT',
    '(NOTAIRE - PRET / ACHAT - MONTANT TOTAL) Tj',
    '0 -16 Td',
    '<00150003001500180013000F00130013> Tj',
    'ET',
  ].join('\n');

  const deflatedCmap = zlib.deflateSync(Buffer.from(cmapStream, 'latin1'));
  const deflatedText = zlib.deflateSync(Buffer.from(textStream, 'latin1'));
  const pdfBuf = Buffer.concat([
    Buffer.from('%PDF-1.4\n', 'latin1'),
    Buffer.from(`1 0 obj << /Filter /FlateDecode /Length ${deflatedCmap.length} >>\nstream\n`, 'latin1'),
    deflatedCmap,
    Buffer.from('\nendstream\nendobj\n', 'latin1'),
    Buffer.from(`2 0 obj << /Filter /FlateDecode /Length ${deflatedText.length} >>\nstream\n`, 'latin1'),
    deflatedText,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);

  const res = extractTextFromPdfBuffer(pdfBuf);
  assert.ok(res.text, 'Expected CMap-decoded text');
  assert.ok(res.stats.cmapEntries && res.stats.cmapEntries >= 12);
  assert.ok(res.text.includes('2 250,00'), `Expected CMap digits in: ${res.text}`);
});





