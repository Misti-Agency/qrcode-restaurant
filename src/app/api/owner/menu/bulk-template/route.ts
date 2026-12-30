import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const sampleRows = [
    {
      Category: "Punjabi",
      "Dish Name": "Paneer Tikka Masala",
      "Food Type": "Veg",
      "Quantity & Price": "Half:160 | Full:260",
      "Taste Tags": "Hot, Spicy, Bestseller",
      Description: "Char-grilled paneer cubes in rich spiced tomato gravy",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "paneer-tikka-masala.jpg",
      "Image URL": "",
    },
    {
      Category: "Soups",
      "Dish Name": "Manchow Soup",
      "Food Type": "Veg",
      "Quantity & Price": "200 ml:90 | 400 ml:160",
      "Taste Tags": "Hot, Spicy",
      Description: "Classic Indo-Chinese soup topped with crispy noodles",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "manchow-soup.jpg",
      "Image URL": "",
    },
    {
      Category: "Noodles & Fried Rice",
      "Dish Name": "Veg Hakka Noodles",
      "Food Type": "Veg",
      "Quantity & Price": "Half:120 | Full:200",
      "Taste Tags": "Hot, Medium Spicy",
      Description: "Wok-tossed noodles with crunchy fresh vegetables",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "veg-hakka-noodles.jpg",
      "Image URL": "",
    },
    {
      Category: "Coffee & Espresso",
      "Dish Name": "Classic Cold Coffee",
      "Food Type": "Veg",
      "Quantity & Price": "300 ml:130",
      "Taste Tags": "Cold, Sweet, Creamy",
      Description: "Chilled espresso blended with milk and ice cream",
      "Allow Extras": "No",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "classic-cold-coffee.jpg",
      "Image URL": "",
    },
  ];

  const guideRows = [
    {
      Column: "Category *",
      Rule: "Required. Write any category like Punjabi, Soups, Pizza, Burgers, Coffee. Auto-created if new.",
      Example: "Punjabi",
    },
    {
      Column: "Dish Name *",
      Rule: "Required. Dish name in English (auto-translates to Gujarati & Hindi for QR customers).",
      Example: "Paneer Tikka Masala",
    },
    {
      Column: "Food Type *",
      Rule: "Required. Use exactly: Veg, Non-Veg, or Egg.",
      Example: "Veg",
    },
    {
      Column: "Quantity & Price *",
      Rule: "Required. Single price: 150 | Half & Full: Half:140 | Full:240 | Volume/Weight: 200 ml:90 | 400 ml:160 or 250 g:120 | 500 g:220 or 6 pcs:110",
      Example: "Half:160 | Full:260",
    },
    {
      Column: "Taste Tags",
      Rule: "Optional (comma separated). Allowed: Hot, Cold, Spicy, Medium Spicy, Mild, Sweet, Tangy, Salty, Crispy, Cheesy, Creamy, Healthy, Jain, Bestseller",
      Example: "Hot, Spicy, Bestseller",
    },
    {
      Column: "Description",
      Rule: "Optional short description shown to customers on QR menu.",
      Example: "Freshly cooked with house spices",
    },
    {
      Column: "Allow Extras",
      Rule: "Optional (Yes or No, default Yes). If Yes, your restaurant's saved Extras auto-attach.",
      Example: "Yes",
    },
    {
      Column: "Customer Note",
      Rule: "Optional (Yes or No, default Yes). Lets customer type cooking instructions.",
      Example: "Yes",
    },
    {
      Column: "In Stock",
      Rule: "Optional (Yes or No, default Yes). Set No to keep dish hidden/out of stock initially.",
      Example: "Yes",
    },
    {
      Column: "Photo File Name",
      Rule: "Optional. File name (e.g. paneer-tikka.jpg) to auto-match when uploading photos in bulk after Excel import.",
      Example: "paneer-tikka.jpg",
    },
    {
      Column: "Image URL",
      Rule: "Optional. Direct https:// link if photo is already online. Otherwise leave blank and upload photos in Step 3 or anytime later.",
      Example: "https://...",
    },
  ];

  const wb = XLSX.utils.book_new();

  const itemsSheet = XLSX.utils.json_to_sheet(sampleRows);
  itemsSheet["!cols"] = [
    { wch: 22 }, // Category
    { wch: 26 }, // Dish Name
    { wch: 12 }, // Food Type
    { wch: 26 }, // Quantity & Price
    { wch: 26 }, // Taste Tags
    { wch: 44 }, // Description
    { wch: 14 }, // Allow Extras
    { wch: 15 }, // Customer Note
    { wch: 10 }, // In Stock
    { wch: 26 }, // Photo File Name
    { wch: 24 }, // Image URL
  ];
  XLSX.utils.book_append_sheet(wb, itemsSheet, "Menu_Items");

  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet["!cols"] = [{ wch: 20 }, { wch: 76 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, guideSheet, "How_To_Fill");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="Misti-Orders-Menu-Template.xlsx"',
    },
  });
}
