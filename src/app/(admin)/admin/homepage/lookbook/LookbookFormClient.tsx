"use client";

import { useFormState } from "react-dom";
import { updateLookbook } from "@/actions/lookbookActions";
import { useCallback, useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { AdminInput } from "@/components/admin/AdminInput";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface LookbookFormClientProps {
  initialLookbook: any | null;
}

const initialState = {
  error: undefined,
  message: "",
  success: false,
};

export function LookbookFormClient({ initialLookbook }: LookbookFormClientProps) {
  const [state, formAction] = useFormState(updateLookbook, initialState);
  const router = useRouter();
  const [newImage, setNewImage] = useState<File | null>(null);
  const [compressing, setCompressing] = useState(false);
  const onBusyChange = useCallback((b: boolean) => setCompressing(b), []);

  useEffect(() => {
    if (state?.success) {
      toast.success(state.message);
      router.push("/admin/homepage/lookbook");
    }
    if (state?.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  return (
    <form
      action={(fd: FormData) => {
        if (newImage) fd.set("backgroundImage", newImage);
        formAction(fd);
      }}
      className="space-y-4"
    >
      {initialLookbook && (
        <input
          type="hidden"
          name="currentImageUrl"
          value={initialLookbook.backgroundImage ?? ""}
        />
      )}
      <div className="flex flex-col space-y-2">
        <Label htmlFor="title">Title</Label>
        <AdminInput
          id="title"
          name="title"
          defaultValue={initialLookbook?.title}
          required
        />
      </div>
      <div className="flex flex-col space-y-2">
        <Label htmlFor="subtitle">Subtitle</Label>
        <AdminInput
          id="subtitle"
          name="subtitle"
          defaultValue={initialLookbook?.subtitle}
          required
        />
      </div>
      <div className="flex flex-col space-y-2">
        <Label htmlFor="ctaButtonText">Button Text</Label>
        <AdminInput
          id="ctaButtonText"
          name="ctaButtonText"
          defaultValue={initialLookbook?.ctaButtonText}
          required
        />
      </div>
      <div className="flex flex-col space-y-2">
        <Label htmlFor="ctaLink">Button Link</Label>
        <AdminInput
          id="ctaLink"
          name="ctaLink"
          defaultValue={initialLookbook?.ctaLink}
          required
        />
      </div>
      <ImageUploadField
        id="backgroundImage"
        label="Background Image"
        preset="content"
        initialUrl={initialLookbook?.backgroundImage}
        onFileChange={setNewImage}
        onBusyChange={onBusyChange}
      />
      <SubmitButton disabled={compressing} className="bg-green-500 text-black hover:bg-green-600">
        Save Lookbook
      </SubmitButton>
    </form>
  );
}
