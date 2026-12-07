"use client";

import { useFormState } from "react-dom";
import { createOrUpdateOffer } from "@/actions/offerActions";
import { useCallback, useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { AdminInput } from "@/components/admin/AdminInput";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface OfferFormClientProps {
  initialOffer: any | null;
  isNew: boolean;
}

const initialState = {
  error: undefined,
  message: "",
  success: false,
};

export function OfferFormClient({ initialOffer, isNew }: OfferFormClientProps) {
  const [state, formAction] = useFormState(createOrUpdateOffer, initialState);
  const router = useRouter();
  const [newImage, setNewImage] = useState<File | null>(null);
  const [compressing, setCompressing] = useState(false);
  const onBusyChange = useCallback((b: boolean) => setCompressing(b), []);

  useEffect(() => {
    if (state?.success) {
      toast.success(state.message);
      router.push("/admin/homepage/offers");
    }
    if (state?.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  return (
    <form
      action={(fd: FormData) => {
        if (newImage) fd.set("image", newImage);
        formAction(fd);
      }}
      className="space-y-4"
    >
      {initialOffer && (
        <input type="hidden" name="offerId" value={initialOffer.id} />
      )}
      {initialOffer && (
        <input
          type="hidden"
          name="currentImageUrl"
          value={initialOffer.image}
        />
      )}
      <div className="flex flex-col space-y-2">
        <Label htmlFor="title">Title</Label>
        <AdminInput
          id="title"
          name="title"
          defaultValue={initialOffer?.title}
          required
        />
      </div>
      <div className="flex flex-col space-y-2">
        <Label htmlFor="ctaButtonText">Button Text</Label>
        <AdminInput
          id="ctaButtonText"
          name="ctaButtonText"
          defaultValue={initialOffer?.ctaButtonText}
          required
        />
      </div>
      <div className="flex flex-col space-y-2">
        <Label htmlFor="ctaLink">Button Link</Label>
        <AdminInput
          id="ctaLink"
          name="ctaLink"
          defaultValue={initialOffer?.ctaLink}
          required
        />
      </div>
      <ImageUploadField
        id="image"
        label="Background Image"
        preset="content"
        initialUrl={initialOffer?.image}
        onFileChange={setNewImage}
        onBusyChange={onBusyChange}
      />
      <SubmitButton disabled={compressing} className="bg-green-500 text-black hover:bg-green-600">
        Save Offer
      </SubmitButton>
    </form>
  );
}
