"use client";

import { useEffect, useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { useImageCompression } from "@/hooks/useImageCompression";
import { describeResultBn, type PresetName } from "@/lib/imageCompress";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

interface ImageUploadFieldProps {
  id: string;
  label: string;
  preset: PresetName;
  /** Already-saved image shown until a new one is picked. */
  initialUrl?: string | null;
  /** Native "required" on the (unnamed) input; cleared if compression fails. */
  required?: boolean;
  /** Receives the compressed file, or null if none / failed. */
  onFileChange: (file: File | null) => void;
  /** True while compressing: use it to disable the submit button. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Single-image picker that compresses in the browser before the form is submitted.
 * The input has no `name`: the parent injects the compressed File into the FormData.
 */
export function ImageUploadField({
  id, label, preset, initialUrl, required, onFileChange, onBusyChange,
}: ImageUploadFieldProps) {
  const { busy, run } = useImageCompression();
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialUrl ?? null);
  const [summary, setSummary] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);
  useEffect(() => () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  const replaceObjectUrl = (next: string | null) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = next;
  };

  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    setSummary(null);
    setNotes([]);
    onFileChange(null);
    const outcome = await run(file, preset);
    if (!outcome.ok) {
      input.value = ""; // so the same file can be picked again, and `required` blocks submit
      setError(outcome.error);
      return;
    }
    const { result } = outcome;
    const url = URL.createObjectURL(result.file);
    replaceObjectUrl(url);
    setPreviewUrl(url);
    setSummary(describeResultBn(result));
    setNotes(result.notes);
    onFileChange(result.file);
  };

  return (
    <div className="flex flex-col space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        type="file"
        accept={IMAGE_ACCEPT}
        required={required}
        onChange={onChange}
        disabled={busy}
        aria-busy={busy}
        aria-describedby={`${id}-status`}
        className="block w-full min-h-[44px] rounded-lg border border-white/10 bg-white/10 p-2 text-base file:mr-3 file:min-h-[36px] file:rounded-md file:border-0 file:bg-white/20 file:px-3 file:text-foreground"
      />
      <div id={`${id}-status`} aria-live="polite" className="text-sm">
        {busy ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
            ছবি ছোট করা হচ্ছে…
          </p>
        ) : null}
        {summary && !busy ? <p className="text-green-400">{summary}</p> : null}
        {notes.map((n) => (
          <p key={n} className="text-amber-400">{n}</p>
        ))}
        {error ? <p role="alert" className="text-red-400">{error}</p> : null}
      </div>
      {previewUrl ? (
        <div className="mt-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt={`${label} preview`} className="max-h-48 w-auto max-w-full rounded-lg" />
        </div>
      ) : null}
    </div>
  );
}
