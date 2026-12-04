import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { isMapsQuotaError, useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { useLocale } from '../i18n/LocaleContext';

export interface AddressAutocompleteInputProps {
  id?: string;
  value: string;
  onChange: (address: string) => void;
  onSelectAddress?: (formattedAddress: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'default' | 'compact';
  mapsEnabled: boolean;
}

function PlacesBackedAddressInput({
  id,
  value,
  onChange,
  onSelectAddress,
  placeholder,
  ariaLabel,
  size = 'default',
}: Omit<AddressAutocompleteInputProps, 'mapsEnabled'>) {
  const { locale, t } = useLocale();
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [hasUserTyped, setHasUserTyped] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    value,
    isOpen && hasUserTyped,
    locale
  );

  // Close dropdown on click outside
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Reset highlighted index whenever suggestion list changes
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [suggestions.length]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const prediction = suggestion.placePrediction;
      if (!prediction) return;

      const fallbackText = prediction.text?.text ?? '';
      setIsOpen(false);
      setHasUserTyped(false);
      setHighlightedIndex(-1);

      if (!placesLib) {
        if (fallbackText) {
          onChange(fallbackText);
          onSelectAddress?.(fallbackText);
        }
        resetSession();
        return;
      }

      setIsFetchingDetails(true);
      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: ['formattedAddress', 'displayName'],
        });

        const resolvedAddress = place.formattedAddress || fallbackText || place.displayName || '';
        if (resolvedAddress) {
          onChange(resolvedAddress);
          onSelectAddress?.(resolvedAddress);
        }
        resetSession();
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place details fetch failed:', err);
        if (fallbackText) {
          onChange(fallbackText);
          onSelectAddress?.(fallbackText);
        }
        resetSession();
      } finally {
        setIsFetchingDetails(false);
      }
    },
    [placesLib, onChange, onSelectAddress, resetSession]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
    setHasUserTyped(true);
    setIsOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && suggestions[highlightedIndex]) {
      e.preventDefault();
      void handleSelectSuggestion(suggestions[highlightedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const showDropdown =
    isOpen && hasUserTyped && (suggestions.length > 0 || (error !== null && value.trim().length >= 3));

  const isCompact = size === 'compact';

  return (
    <div ref={containerRef} className="relative w-full">
      <MapPin
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${
          isCompact ? 'left-2.5 w-3.5 h-3.5' : 'left-3 w-4 h-4'
        }`}
        aria-hidden="true"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={showDropdown}
        aria-autocomplete="list"
        aria-controls={id ? `${id}-listbox` : undefined}
        autoComplete="off"
        value={value}
        onChange={handleInputChange}
        onFocus={() => {
          if (hasUserTyped && suggestions.length > 0) {
            setIsOpen(true);
          }
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={
          isCompact
            ? 'w-full h-9 pl-8 pr-7 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-700 focus:outline-none transition-colors'
            : 'w-full h-11 pl-9 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 transition-colors'
        }
      />

      {(isLoading || isFetchingDetails) && (
        <Loader2
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 animate-spin ${
            isCompact ? 'right-2 w-3.5 h-3.5' : 'right-3 w-4 h-4'
          }`}
          aria-hidden="true"
        />
      )}

      {showDropdown && (
        <div
          id={id ? `${id}-listbox` : undefined}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden"
        >
          {error ? (
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600">
              <span>{t.autocomplete.unavailable}</span>
              <button
                type="button"
                onClick={retry}
                className="font-medium text-teal-700 hover:underline cursor-pointer shrink-0"
              >
                {t.autocomplete.retry}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {suggestions.map((suggestion, idx) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                const mainText = pred.mainText?.text || pred.text?.text || '';
                const secondaryText = pred.secondaryText?.text || '';
                const isHighlighted = idx === highlightedIndex;

                return (
                  <li
                    key={pred.placeId || `${mainText}-${idx}`}
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      void handleSelectSuggestion(suggestion);
                    }}
                    className={`px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer transition-colors ${
                      isHighlighted ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <MapPin
                      className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                        {mainText}
                      </div>
                      {secondaryText && (
                        <div className="text-xs text-slate-500 truncate">{secondaryText}</div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Required Google attribution for custom Places Autocomplete dropdown */}
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
            <span className="text-[10px] font-medium text-slate-400 tracking-tight">
              {t.autocomplete.poweredByGoogle}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function AddressAutocompleteInput({
  mapsEnabled,
  ...props
}: AddressAutocompleteInputProps) {
  if (mapsEnabled) {
    return <PlacesBackedAddressInput {...props} />;
  }

  const isCompact = props.size === 'compact';
  return (
    <div className="relative w-full">
      <MapPin
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${
          isCompact ? 'left-2.5 w-3.5 h-3.5' : 'left-3 w-4 h-4'
        }`}
        aria-hidden="true"
      />
      <input
        id={props.id}
        type="text"
        aria-label={props.ariaLabel}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
        className={
          isCompact
            ? 'w-full h-9 pl-8 pr-2.5 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-700 focus:outline-none'
            : 'w-full h-11 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15'
        }
      />
    </div>
  );
}
