export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

interface WeekendPickerProps {
  value: number[];
  onChange: (value: number[]) => void;
  disabled?: boolean;
}

/** Checkbox tujuh hari untuk menentukan akhir pekan. */
export function WeekendPicker({ value, onChange, disabled = false }: WeekendPickerProps) {
  const toggle = (day: number) => {
    const next = value.includes(day) ? value.filter((item) => item !== day) : [...value, day];
    onChange([...next].sort((a, b) => a - b));
  };

  const allSelected = value.length === 7;

  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-xs font-medium text-slate-600">Akhir pekan (hari non-kerja)</legend>
      <div className="flex flex-wrap gap-2">
        {DAY_NAMES.map((name, day) => (
          <label
            key={name}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition ${
              value.includes(day)
                ? 'border-brand-500 bg-brand-50 text-brand-700'
                : 'border-slate-300 bg-white text-slate-600'
            }`}
          >
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-brand-600"
              checked={value.includes(day)}
              onChange={() => toggle(day)}
            />
            {name}
          </label>
        ))}
      </div>
      {allSelected ? (
        <p role="alert" className="mt-1 text-xs text-red-600">
          Akhir pekan tidak boleh mencakup ketujuh hari.
        </p>
      ) : null}
    </fieldset>
  );
}
