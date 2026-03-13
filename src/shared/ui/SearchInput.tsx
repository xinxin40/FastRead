import type { InputHTMLAttributes } from 'react'

interface SearchInputProps extends InputHTMLAttributes<HTMLInputElement> {
  onSearch?: (value: string) => void
}

export function SearchInput({ className = '', onSearch, onChange, ...props }: SearchInputProps) {
  return (
    <div className={`relative group ${className}`}>
      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400 group-focus-within:text-primary transition-colors">
        <span className="material-symbols-outlined text-xl">search</span>
      </div>
      <input
        className="block w-full rounded-lg border-none bg-slate-100 pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-primary/20 placeholder:text-slate-500 transition-all"
        type="text"
        onChange={(e) => {
          onChange?.(e)
          onSearch?.(e.target.value)
        }}
        {...props}
      />
    </div>
  )
}
