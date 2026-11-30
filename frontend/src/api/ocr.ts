import client from "./client";

export interface OcrItemCandidate {
  name: string;
  quantity: number;
  price: number | null;
  category_suggestion: string | null;
}

interface OcrScanResponse {
  items: OcrItemCandidate[];
}

export async function scanReceipt(imageBase64: string): Promise<OcrItemCandidate[]> {
  const { data } = await client.post<OcrScanResponse>("/api/ocr/scan", {
    image: imageBase64,
  });
  return data.items;
}
