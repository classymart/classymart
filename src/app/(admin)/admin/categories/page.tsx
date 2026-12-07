import { requireAdminPage } from "@/lib/auth/requireAdmin";
import { getAdminCategories } from "@/lib/catalog";
import CategoriesManager from "./CategoriesManager";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  await requireAdminPage();
  const { categories, tableReady, unlinked } = await getAdminCategories();
  return <CategoriesManager categories={categories} tableReady={tableReady} unlinked={unlinked} />;
}
