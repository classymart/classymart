"use client";

import { useFormState } from "react-dom";
import { createOrUpdateSocialPost } from "@/actions/homepageActions";
import { useCallback, useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { AdminInput } from "@/components/admin/AdminInput";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface SocialPostFormClientProps {
  initialPost: any | null;
  isNew: boolean;
}

const initialState = {
  error: undefined,
  message: "",
  success: false,
};

export function SocialPostFormClient({ initialPost, isNew }: SocialPostFormClientProps) {
  const [state, formAction] = useFormState(createOrUpdateSocialPost, initialState);
  const router = useRouter();
  const [newImage, setNewImage] = useState<File | null>(null);
  const [compressing, setCompressing] = useState(false);
  const onBusyChange = useCallback((b: boolean) => setCompressing(b), []);

  useEffect(() => {
    if (state?.success) {
      toast.success(state.message);
      router.push("/admin/homepage/social");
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
      {initialPost && (
        <input type="hidden" name="postId" value={initialPost.id} />
      )}
      {initialPost && (
        <input
          type="hidden"
          name="currentImageUrl"
          value={initialPost.image}
        />
      )}
      <div className="flex flex-col space-y-2">
        <Label htmlFor="postLink">Post Link (Facebook, Instagram, or TikTok URL)</Label>
        <AdminInput
          id="postLink"
          name="postLink"
          defaultValue={initialPost?.postLink}
          placeholder="https://instagram.com/p/..."
          required
        />
      </div>
      <ImageUploadField
        id="image"
        label="Post Image"
        preset="content"
        initialUrl={initialPost?.image}
        required={isNew}
        onFileChange={setNewImage}
        onBusyChange={onBusyChange}
      />
      <SubmitButton disabled={compressing} className="bg-green-500 text-black hover:bg-green-600">
        Save Social Post
      </SubmitButton>
    </form>
  );
}
