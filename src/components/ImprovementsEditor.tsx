import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ImprovementCategory, ImprovementItem } from '../types/calculator';
import { formatCurrency } from '../utils/calculations';

interface ImprovementsEditorProps {
  items: ImprovementItem[];
  onChange: (items: ImprovementItem[]) => void;
}

const CATEGORIES: ImprovementCategory[] = [
  'Kitchen & Bath',
  'Roof & Exterior',
  'Systems & Mechanical',
  'Flooring & Interior',
  'Addition & Structural',
  'Landscaping & Outdoor',
  'Other',
];

const QUICK_ADD_TEMPLATES: { name: string; category: ImprovementCategory; cost: number }[] = [
  { name: 'Roof Replacement', category: 'Roof & Exterior', cost: 16000 },
  { name: 'Bathroom Remodel', category: 'Kitchen & Bath', cost: 14500 },
  { name: 'New Windows', category: 'Roof & Exterior', cost: 11000 },
  { name: 'Deck or Patio', category: 'Landscaping & Outdoor', cost: 9500 },
  { name: 'Solar Panels', category: 'Systems & Mechanical', cost: 18000 },
];

export function ImprovementsEditor({ items, onChange }: ImprovementsEditorProps) {
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ImprovementCategory>('Kitchen & Bath');
  const [newCost, setNewCost] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = Math.max(0, parseFloat(newCost) || 0);
    const trimmed = newName.trim();
    if (!trimmed && costNum <= 0) return;

    const item: ImprovementItem = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed || newCategory,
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
      <p className="text-xs text-slate-500 leading-relaxed">
        Capital improvements add permanent value to the home and increase your IRS adjusted cost
        basis, reducing potential capital gains taxes at sale.
      </p>

      {/* Itemized list */}
      {items.length > 0 ? (
        <div className="divide-y divide-slate-100 border-y border-slate-200">
          <div className="hidden sm:grid sm:grid-cols-12 gap-3 py-2 text-xs font-medium text-slate-500">
            <div className="col-span-5">Improvement description</div>
            <div className="col-span-4">Category</div>
            <div className="col-span-2 text-right">Cost</div>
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
                  aria-label="Improvement name"
                  value={item.name}
                  onChange={(e) => handleUpdate(item.id, { name: e.target.value })}
                  placeholder="Project name"
                  className="w-full h-9 px-2.5 text-sm text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-700 focus:bg-white rounded-md focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-4">
                <select
                  aria-label="Improvement category"
                  value={item.category}
                  onChange={(e) =>
                    handleUpdate(item.id, { category: e.target.value as ImprovementCategory })
                  }
                  className="w-full h-9 px-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:border-teal-700 focus:bg-white focus:outline-none transition-colors"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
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
                    aria-label="Improvement cost"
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
                  aria-label={`Remove ${item.name}`}
                  className="sm:hidden p-2 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="hidden sm:flex sm:col-span-1 justify-end">
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}

          <div className="py-2.5 flex items-center justify-between text-sm">
            <span className="text-slate-600 font-medium">
              Total capital improvements ({items.length} {items.length === 1 ? 'item' : 'items'})
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(totalCost)}
            </span>
          </div>
        </div>
      ) : (
        <div className="py-6 text-center border-y border-slate-200">
          <p className="text-sm text-slate-600">No capital improvements recorded yet.</p>
          <p className="text-xs text-slate-400 mt-1">
            Add renovations, roof replacements, or major upgrades below to include them in your cost basis.
          </p>
        </div>
      )}

      {/* Add New Improvement Form */}
      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-5">
          <label htmlFor="new-imp-name" className="block text-xs font-medium text-slate-600 mb-1">
            Add improvement
          </label>
          <input
            id="new-imp-name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g., Finished Basement"
            className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
          />
        </div>

        <div className="sm:col-span-3">
          <label htmlFor="new-imp-cat" className="block text-xs font-medium text-slate-600 mb-1">
            Category
          </label>
          <select
            id="new-imp-cat"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as ImprovementCategory)}
            className="w-full h-10 px-2.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg focus:border-teal-700 focus:outline-none"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="new-imp-cost" className="block text-xs font-medium text-slate-600 mb-1">
            Cost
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
            Add Item
          </button>
        </div>
      </form>

      {/* Quick-add common upgrades */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs">
        <span className="text-slate-500">Quick add:</span>
        {QUICK_ADD_TEMPLATES.map((tpl) => (
          <button
            key={tpl.name}
            type="button"
            onClick={() => handleQuickAdd(tpl)}
            className="text-teal-700 hover:text-teal-900 hover:underline transition-colors whitespace-nowrap cursor-pointer"
          >
            + {tpl.name} ({formatCurrency(tpl.cost)})
          </button>
        ))}
      </div>
    </div>
  );
}
