import type { Metadata } from "next";
import { cmsClient } from "@/features/cms/lib/strapi";
import { SubmitSkillForm } from "./SubmitSkillForm";

export const metadata: Metadata = {
  title: "Submit a skill",
};

async function fetchCategories(): Promise<string[]> {
  try {
    const res = await cmsClient
      .collection("api::skill-category.skill-category")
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

export default async function SubmitSkillPage() {
  const categories = await fetchCategories();
  return <SubmitSkillForm initialCategories={categories} />;
}
