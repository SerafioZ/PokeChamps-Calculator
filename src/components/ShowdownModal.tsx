import React, { useEffect, useId, useState } from 'react';

interface ShowdownModalProps {
  title: string;
  action: 'import' | 'export';
  exportText: string;
  onImport: (paste: string) => boolean;
  onClose: () => void;
}

export const ShowdownModal: React.FC<ShowdownModalProps> = ({
  title,
  action,
  exportText,
  onImport,
  onClose,
}) => {
  const headingId = useId();
  const textareaId = useId();
  const [pasteText, setPasteText] = useState(action === 'export' ? exportText : '');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pasteText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Clipboard access failed. Select the text above and press Ctrl+C.');
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) {
      setErrorMsg('Paste a Pokémon Showdown set before importing.');
      return;
    }
    const ok = onImport(pasteText);
    if (!ok) {
      setErrorMsg('Could not parse Pokémon set. Check the species header line and try again.');
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleImportSubmit}
        className="w-full max-w-lg rounded-lg bg-[#14161A] border border-white/[0.12] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_25px_50px_-12px_rgba(0,0,0,0.65)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07]">
          <div>
            <h2 id={headingId} className="text-[14px] font-semibold text-[#F4F4F5]">
              {title}
            </h2>
            <p className="text-[12px] text-[#A6AAB4]">
              Pokémon Champions SP format (0-32 SP per stat, 66 SP max)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="px-2.5 py-1 rounded-md text-[12px] text-[#A6AAB4] hover:text-[#F4F4F5] hover:bg-[#1B1E24]"
          >
            Esc
          </button>
        </div>

        <div className="p-4 space-y-3">
          <label htmlFor={textareaId} className="block text-[13px] font-medium text-[#D8DCE6]">
            Showdown Paste Text
          </label>
          <textarea
            id={textareaId}
            rows={9}
            autoFocus
            value={pasteText}
            readOnly={action === 'export'}
            onChange={(e) => {
              setPasteText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={`Torkoal @ Charcoal\nAbility: Drought\nLevel: 50\nSPs: 32 HP / 32 SpA / 2 SpD\nQuiet Nature\n- Eruption\n- Heat Wave\n- Earth Power\n- Protect`}
            className="w-full rounded-lg bg-[#0B0C0E] border border-white/[0.08] p-3 text-[13px] font-mono text-[#F4F4F5] placeholder:text-[#8F94A0]"
          />

          {errorMsg && (
            <p role="alert" className="text-[13px] text-rose-300">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-[13px] font-medium bg-[#1B1E24] border border-white/[0.07] hover:bg-[#232730] text-[#D8DCE6]"
            >
              Close
            </button>

            {action === 'export' ? (
              <button
                type="button"
                onClick={handleCopy}
                className="px-4 py-1.5 rounded-lg text-[13px] font-semibold bg-[#F4F4F5] text-[#0B0C0E] hover:bg-white"
              >
                {copied ? 'Copied to Clipboard' : 'Copy Paste'}
              </button>
            ) : (
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-[13px] font-semibold bg-[#F4F4F5] text-[#0B0C0E] hover:bg-white"
              >
                Apply Set
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
