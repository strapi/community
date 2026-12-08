import type { Metadata } from "next";
import { cmsClient } from "@/features/cms/lib/strapi";
import { SubmitShowcaseForm } from "./SubmitShowcaseForm";

export const metadata: Metadata = {
  title: "Submit a showcase",
};

async function fetchCategories(): Promise<string[]> {
  try {
    const res = await cmsClient
      .collection("api::showcase-category.showcase-category")
      .find({
        pagination: { pageSize: 100 },
        sort: ["name:asc"],
        fields: ["name"],
      } as object);
    const data = (res as { data: Array<{ name?: string }> }).data ?? [];
    return data.map((c) => c.name).filter((n): n is string => Boolean(n));
  } catch {
    return [];
  }
}

export default async function SubmitShowcasePage() {
  const categories = await fetchCategories();
  return <SubmitShowcaseForm initialCategories={categories} />;
}
