"use client";

import { useState } from "react";
import { HexColorPicker } from "react-colorful";
import { AdminInput } from "./AdminInput";
import { Label } from "../ui/label";
import { DEFAULT_SWATCH_HEX, normalizeHex } from "@/lib/productInput";

interface ColorSwatch {
  name: string;
  hex: string;
}

interface ColorSwatchManagerProps {
  value: ColorSwatch[];
  onChange: (swatches: ColorSwatch[]) => void;
  error?: string;
}

// A color name is enough. The hex is optional: blank or invalid falls back to a
// neutral grey (the server applies the same rule).
export function ColorSwatchManager({ value, onChange, error }: ColorSwatchManagerProps) {
  const [name, setName] = useState("");
  const [hex, setHex] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [localError, setLocalError] = useState("");

  const previewHex = normalizeHex(hex) ?? DEFAULT_SWATCH_HEX;

  const add = () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) {
      setLocalError("Type a color name first.");
      return;
    }
    if (value.some((s) => s.name.toLowerCase() === n.toLowerCase())) {
      setLocalError("That color is already added.");
      return;
    }
    onChange([...value, { name: n, hex: normalizeHex(hex) ?? DEFAULT_SWATCH_HEX }]);
    setName("");
    setHex("");
    setShowPicker(false);
    setLocalError("");
  };

  const msg = localError || error;

  return (
    <div className="space-y-3">
      <Label htmlFor="newColorName">Colors (optional)</Label>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((s, i) => (
            <li
              key={`${s.name}-${i}`}
              className="flex items-center gap-2 pl-2 pr-1 py-1 bg-white/5 border border-muted-gold/20 rounded-full text-sm"
            >
              <span
                className="w-5 h-5 rounded-full border border-white/30"
                style={{ backgroundColor: s.hex }}
                aria-hidden
              />
              <span>{s.name}</span>
              <button
                type="button"
                onClick={() => onChange(value.filter((_, idx) => idx !== i))}
                aria-label={`Remove ${s.name}`}
                className="w-8 h-8 rounded-full text-red-400 hover:bg-red-500/20"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <AdminInput
          id="newColorName"
          value={name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
            setName(e.target.value);
            setLocalError("");
          }}
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Color name, e.g. Navy Blue"
        />
        <button
          type="button"
          onClick={add}
          className="px-5 min-h-[44px] bg-green-500 text-black hover:bg-green-600 rounded-lg font-medium"
        >
          Add color
        </button>
      </div>

      <button
        type="button"
        onClick={() => setShowPicker((v) => !v)}
        className="text-sm underline text-muted-foreground min-h-[32px]"
      >
        {showPicker ? "Hide color picker" : "Pick a shade (optional)"}
      </button>

      {showPicker && (
        <div className="space-y-3 p-3 border border-muted-gold/20 rounded-lg bg-white/5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded border border-white/30 shrink-0"
              style={{ backgroundColor: previewHex }}
            />
            <AdminInput
              value={hex}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHex(e.target.value)}
              placeholder="#1e3a8a (optional)"
              aria-label="Hex code"
            />
          </div>
          <HexColorPicker color={previewHex} onChange={setHex} />
        </div>
      )}

      {msg && <p className="text-sm text-red-400">{msg}</p>}
    </div>
  );
}
