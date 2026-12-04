import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { ImprovementCategory, ImprovementItem } from '../types/calculator';
import { formatCurrency } from '../utils/calculations';

interface ImprovementsEditorProps {
  items: ImprovementItem[];
  onChange: (items: ImprovementItem[]) => void;
}

const CATEGORIES: ImprovementCategory[] = [
  'kitchen_bath',
  'roof_exterior',
  'systems_mechanical',
  'flooring_interior',
  'addition_structural',
  'landscaping_outdoor',
  'other',
];

export function ImprovementsEditor({ items, onChange }: ImprovementsEditorProps) {
  const { locale, t } = useLocale();
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ImprovementCategory>('kitchen_bath');
  const [newCost, setNewCost] = useState('');

  const quickTemplates: { key: string; name: string; category: ImprovementCategory; cost: number }[] = [
    { key: 'roof', name: t.improvements.quickTemplates.roof, category: 'roof_exterior', cost: 16500 },
    { key: 'bath', name: t.improvements.quickTemplates.bath, category: 'kitchen_bath', cost: 15000 },
    { key: 'windows', name: t.improvements.quickTemplates.windows, category: 'roof_exterior', cost: 12000 },
    { key: 'deck', name: t.improvements.quickTemplates.deck, category: 'landscaping_outdoor', cost: 10000 },
    { key: 'heatPump', name: t.improvements.quickTemplates.heatPump, category: 'systems_mechanical', cost: 11500 },
  ];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Math.max(0, parseFloat(newCost) || 0);
    const trimmed = newName.trim();
    if (!trimmed && costNum <= 0) return;

    const item: ImprovementItem = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed || t.categories[newCategory],
      category: newCategory,
      cost: costNum,
    };

    onChange([...items, item]);
    setNewName('');
    setNewCost('');
  };

  const handleQuickAdd = (tpl: { name: string; category: ImprovementCategory; cost: number }) => {
    const item: ImprovementItem = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: tpl.name,
      category: tpl.category,
      cost: tpl.cost,
    };
    onChange([...items, item]);
  };

  const handleUpdate = (id: string, patch: Partial<ImprovementItem>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleDelete = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const totalCost = items.reduce((sum, i) => sum + (Number.isFinite(i.cost) ? i.cost : 0), 0);

  return (
    <div className="pt-4 space-y-5">
      <p className="text-xs text-slate-500 leading-relaxed">{t.improvements.intro}</p>

      {/* Itemized list */}
      {items.length > 0 ? (
        <div className="divide-y divide-slate-100 border-y border-slate-200">
          <div className="hidden sm:grid sm:grid-cols-12 gap-3 py-2 text-xs font-medium text-slate-500">
            <div className="col-span-5">{t.improvements.colDescription}</div>
            <div className="col-span-4">{t.improvements.colCategory}</div>
            <div className="col-span-2 text-right">{t.improvements.colCost}</div>
            <div className="col-span-1" />
          </div>

          {items.map((item) => (
            <div
              key={item.id}
              className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center"
            >
              <div className="sm:col-span-5">
                <input
                  type="text"
                  aria-label={t.improvements.nameAria}
                  value={item.name}
                  onChange={(e) => handleUpdate(item.id, { name: e.target.value })}
                  placeholder={t.improvements.namePlaceholder}
                  className="w-full h-9 px-2.5 text-sm text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-700 focus:bg-white rounded-md focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-4">
                <select
                  aria-label={t.improvements.categoryAria}
                  value={item.category}
                  onChange={(e) =>
                    handleUpdate(item.id, { category: e.target.value as ImprovementCategory })
                  }
                  className="w-full h-9 px-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:border-teal-700 focus:bg-white focus:outline-none transition-colors"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {t.categories[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 flex items-center gap-2 sm:block">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    aria-label={t.improvements.costAria}
                    min={0}
                    step={250}
                    value={item.cost}
                    onChange={(e) =>
                      handleUpdate(item.id, {
                        cost: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full h-9 pl-6 pr-2 text-right text-sm font-mono tabular-nums text-slate-900 border border-slate-200 rounded-md focus:border-teal-700 focus:outline-none transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={`${t.improvements.removeAria} ${item.name}`}
                  className="sm:hidden p-2 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="hidden sm:flex sm:col-span-1 justify-end">
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={`${t.improvements.removeAria} ${item.name}`}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}

          <div className="py-2.5 flex items-center justify-between text-sm">
            <span className="text-slate-600 font-medium">
              {t.improvements.totalLabel} ({items.length}{' '}
              {items.length === 1 ? t.improvements.itemSingular : t.improvements.itemPlural})
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(totalCost, false, locale)}
            </span>
          </div>
        </div>
      ) : (
        <div className="py-6 text-center border-y border-slate-200">
          <p className="text-sm text-slate-600">{t.improvements.emptyTitle}</p>
          <p className="text-xs text-slate-400 mt-1">{t.improvements.emptyHint}</p>
        </div>
      )}

      {/* Add New Improvement Form */}
      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-5">
          <label htmlFor="new-imp-name" className="block text-xs font-medium text-slate-600 mb-1">
            {t.improvements.addLabel}
          </label>
          <input
            id="new-imp-name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t.improvements.addPlaceholder}
            className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
          />
        </div>

        <div className="sm:col-span-3">
          <label htmlFor="new-imp-cat" className="block text-xs font-medium text-slate-600 mb-1">
            {t.improvements.addCategoryLabel}
          </label>
          <select
            id="new-imp-cat"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as ImprovementCategory)}
            className="w-full h-10 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg focus:border-teal-700 focus:outline-none"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t.categories[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="new-imp-cost" className="block text-xs font-medium text-slate-600 mb-1">
            {t.improvements.addCostLabel}
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
              $
            </span>
            <input
              id="new-imp-cost"
              type="number"
              min={0}
              step={500}
              value={newCost}
              onChange={(e) => setNewCost(e.target.value)}
              placeholder="12000"
              className="w-full h-10 pl-6 pr-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>
        </div>

        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {t.improvements.addButton}
          </button>
        </div>
      </form>

      {/* Quick-add common Canadian upgrades */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs">
        <span className="text-slate-500">{t.improvements.quickAddLabel}</span>
        {quickTemplates.map((tpl) => (
          <button
            key={tpl.key}
            type="button"
            onClick={() => handleQuickAdd(tpl)}
            className="text-teal-700 hover:text-teal-900 hover:underline transition-colors whitespace-nowrap cursor-pointer"
          >
            + {tpl.name} ({formatCurrency(tpl.cost, false, locale)})
          </button>
        ))}
      </div>
    </div>
  );
}
