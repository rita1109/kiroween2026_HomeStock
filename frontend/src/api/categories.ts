import client from "./client";

export interface Category {
  id: string;
  household_id: string;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
  item_count?: number;
}

export interface CreateCategoryData {
  name: string;
  icon: string;
}

export async function getCategories(): Promise<Category[]> {
  const { data } = await client.get<Category[]>("/api/categories");
  return data;
}

export async function createCategory(
  categoryData: CreateCategoryData
): Promise<Category> {
  const { data } = await client.post<Category>("/api/categories", categoryData);
  return data;
}

export async function updateCategory(
  id: string,
  categoryData: Partial<CreateCategoryData>
): Promise<Category> {
  const { data } = await client.put<Category>(
    `/api/categories/${id}`,
    categoryData
  );
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  await client.delete(`/api/categories/${id}`);
}
