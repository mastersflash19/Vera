import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudSun,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import editorialCobalt from "./assets/editorial-cobalt.png";
import editorialMenswear from "./assets/editorial-menswear.png";
import {
  evaluateOfferWithAgent,
  isAiAvailable,
  restructureWardrobeWithAgent,
  reviewGarmentWithAgent,
  scanGarmentWithAgent,
  type ClothingReviewOutput,
  type GarmentScanOutput,
  type OfferAgentOutput,
  type WardrobeAgentOutput,
} from "./lib/agents";
import { fetchLiveWeather, type LiveWeatherSnapshot } from "./lib/weather";

type Gender = "women" | "men";
type AppMode = "storefront" | "agent" | "wardrobe" | "collection";
type AgentTab = "scan" | "queue" | "earnings";
type Occasion = "Everyday / Campus" | "Smart Casual / Studio" | "Evening / Event";
interface BagLine {
  key: string;
  name: string;
  price: number;
  image: string;
  qty: number;
}
type Panel = null | "bag" | "saved" | "ordered";
type IconName = "arrow" | "bag" | "chevron" | "heart" | "menu" | "search" | "user" | "x";

interface ScanResult extends GarmentScanOutput {
  id: string;
  imageUrl: string;
  liveAi: boolean;
}

interface ActiveListing extends ScanResult {
  status: "Active" | "Offer Received" | "Auto-Countered" | "Sold";
  views: number;
  offerAmount?: number;
  soldPrice?: number;
  buyerMessage?: string;
  agentNegotiation?: OfferAgentOutput;
}

interface WardrobePiece {
  id: string;
  name: string;
  brand: string;
  retailerRef: string;
  slot: "Top" | "Layer" | "Bottom" | "Footwear";
  vibe: "Sculptural" | "Tailored" | "Relaxed" | "Statement";
  wearCount30d: number;
  decision: "Core Rotation" | "Restructure / Re-style" | "Cash-Out Candidate";
  estResaleValue: number;
  imageUrl: string;
}

const SELLER_SHARE = 0.88;

const parseZar = (label: string) => Number(label.replace(/[^0-9.]/g, "")) || 0;
const formatZar = (n: number) => `R${Math.round(n).toLocaleString("en-US")}`;

// Which "shop by mood" tiles each product belongs to.
const MOOD_BY_PRODUCT: Record<number, string[]> = {
  1: ["New forms", "After dark"],
  2: ["New forms", "Soft tailoring"],
  3: ["Soft tailoring", "After dark"],
  4: ["Modern tailoring", "Evening codes"],
  5: ["Modern tailoring", "Utility refined"],
  6: ["Utility refined", "Evening codes"],
};

interface RealPick {
  store: string;
  name: string;
  detail: string;
  price: number;
  priceLabel: string;
  was?: string;
  url: string;
  listingOnly?: boolean;
}

// Real products from South African stores, looked up on 12 Dec 2026.
// Prices are as shown on each store page at lookup time (some pages were cached copies)
// and can change, so every card links to the store to confirm.
const ZARA_MAN_BLAZERS = "https://www.zara.com/za/en/man-blazers-l608.html";
const REAL_PICKS: Record<string, RealPick[]> = {
  "Modern tailoring": [
    {
      store: "Zara",
      name: "100% Wool Suit Blazer",
      detail: "Navy, regular fit, notch lapel, wool shell",
      price: 3299,
      priceLabel: "R3,299",
      url: "https://www.zara.com/za/en/100-wool-suit-blazer-p04949218.html",
    },
    {
      store: "Zara",
      name: "Relaxed Fit Cotton/Linen Suit Blazer",
      detail: "Sand, 52% cotton 48% linen, half-lined",
      price: 2599,
      priceLabel: "R2,599",
      url: "https://www.zara.com/za/en/cotton-and-linen-suit-pT9414464439.html",
    },
    {
      store: "Zara",
      name: "Textured Suit",
      detail: "Blue, slim-fit wool blend. Blazer price shown; trousers R1,299",
      price: 2899,
      priceLabel: "R2,899",
      url: "https://www.zara.com/za/en/textured-suit-pT9291677048.html",
    },
    {
      store: "Zara",
      name: "Double-Breasted Pinstripe Suit Blazer",
      detail: "Grey, viscose, relaxed fit. Trousers R999",
      price: 2299,
      priceLabel: "R2,299",
      url: "https://www.zara.com/za/en/pinstripe-suit-pT9220194706.html",
    },
  ],
  "Utility refined": [
    {
      store: "G-Star",
      name: "Utility Overshirt",
      detail: "Medium blue, 100% cotton canvas, flap and snap pockets",
      price: 2099.4,
      priceLabel: "R2,099.40",
      was: "R3,499",
      url: "https://www.g-star.com/en_za/shop/men/overshirts/d25182-d894-g925",
    },
    {
      store: "Nike",
      name: "Club Cargo Trousers",
      detail: "Medium Olive, heavyweight twill, press-stud cargo pockets",
      price: 1699.95,
      priceLabel: "R1,699.95",
      url: "https://www.nike.com/za/t/club-cargo-trousers-mgpp5d",
    },
    {
      store: "Zara",
      name: "Regular Fit Pocket Overshirt",
      detail: "Listed in Zara's men's blazers and overshirts",
      price: 1799,
      priceLabel: "R1,799",
      url: ZARA_MAN_BLAZERS,
      listingOnly: true,
    },
    {
      store: "Zara",
      name: "Cotton Relaxed Fit Blazer",
      detail: "Unstructured everyday blazer",
      price: 1299,
      priceLabel: "R1,299",
      url: ZARA_MAN_BLAZERS,
      listingOnly: true,
    },
  ],
  "Evening codes": [
    {
      store: "Zara",
      name: "Wool Blend Tuxedo-Style Suit Blazer",
      detail: "Tuxedo-style lapel",
      price: 2599,
      priceLabel: "R2,599",
      url: ZARA_MAN_BLAZERS,
      listingOnly: true,
    },
    {
      store: "Zara",
      name: "Regular Fit Velvet Blazer",
      detail: "Velvet, regular fit",
      price: 2299,
      priceLabel: "R2,299",
      url: ZARA_MAN_BLAZERS,
      listingOnly: true,
    },
    {
      store: "Zara",
      name: "Combined Velvet Double-Breasted Blazer",
      detail: "Velvet, double-breasted",
      price: 2299,
      priceLabel: "R2,299",
      url: ZARA_MAN_BLAZERS,
      listingOnly: true,
    },
  ],
  "New forms": [
    {
      store: "H&M at Superbalist",
      name: "Draped One-Shoulder Dress",
      detail: "Black",
      price: 699,
      priceLabel: "R699",
      url: "https://superbalist.com/women/dresses/casual/draped-one-shoulder-dress-black-1349843001/1783875?clickRef=catalogue",
    },
    {
      store: "H&M at Superbalist",
      name: "Twist-Detail Halterneck Dress",
      detail: "Light pink",
      price: 329,
      priceLabel: "R329",
      url: "https://superbalist.com/women/dresses/casual/twist-detail-halterneck-dress-light-pink-1340170001/1783697?clickRef=catalogue",
    },
    {
      store: "H&M at Superbalist",
      name: "Asymmetric Jersey Dress",
      detail: "Dark beige, leopard print",
      price: 379,
      priceLabel: "R379",
      url: "https://superbalist.com/women/dresses/casual/asymmetric-jersey-dress-dark-beige-leopard-print-1338762002/1783687?clickRef=catalogue",
    },
  ],
  "Soft tailoring": [
    {
      store: "Zara",
      name: "ZW Collection Oversize Blazer",
      detail: "Dark grey, double-breasted, loose fit",
      price: 2299,
      priceLabel: "R2,299",
      url: "https://www.zara.com/za/en/zw-collection-oversize-blazer-p03811259.html",
    },
    {
      store: "Zara",
      name: "Textured Linen Blend Suit",
      detail: "Relaxed double-breasted blazer with pleated straight-leg trousers",
      price: 1299,
      priceLabel: "R1,299",
      was: "R2,899",
      url: "https://www.zara.com/za/en/textured-linen-blend-suit-pT9828403501.html",
    },
  ],
  "After dark": [
    {
      store: "Forever New at Superbalist",
      name: "Ivy Lace Corset Drape Maxi Dress",
      detail: "Black",
      price: 2599,
      priceLabel: "R2,599",
      url: "https://superbalist.com/women/dresses/formal/ivy-lace-corset-drape-maxi-dress-in-black/1720828",
    },
    {
      store: "Forever New at Superbalist",
      name: "Nellie Lace Halter Maxi Dress",
      detail: "Black and nude",
      price: 2499,
      priceLabel: "R2,499",
      url: "https://superbalist.com/women/dresses/formal/nellie-lace-halter-maxi-dress-in-black-nude/1750932",
    },
    {
      store: "Forever New at Superbalist",
      name: "Becca Cowl Halter Satin Dress",
      detail: "Seafoam aqua",
      price: 2099,
      priceLabel: "R2,099",
      url: "https://superbalist.com/women/dresses/formal/becca-cowl-halter-satin-dress-in-seafoam-aqua/1758190",
    },
    {
      store: "Trendyol at Superbalist",
      name: "Strapless Straight-Cut Maxi Knit Evening Dress",
      detail: "Burgundy",
      price: 999,
      priceLabel: "R999",
      url: "https://superbalist.com/women/dresses/formal/strapless-straight-cut-maxi-knit-evening-dress-burgundy/1750728",
    },
  ],
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_PIECE_IMAGE =
  "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=600&q=80";

const HERO_IMAGES: Record<Gender, { src: string; alt: string; piece: string; price: string }> = {
  women: {
    src: editorialCobalt,
    alt: "Editorial womenswear look in sculptural cobalt silhouette",
    piece: "Cobalt 01",
    price: "R7,400",
  },
  men: {
    src: editorialMenswear,
    alt: "Editorial menswear look in structured tailoring",
    piece: "Frame 02",
    price: "R8,200",
  },
};

// Grounded SA retail reference items (ZAR)
const SA_BRAND_PRESETS: Array<Omit<WardrobePiece, "id">> = [
  {
    name: "Relaxed Fit Linen-Blend Resort Shirt",
    brand: "H&M",
    retailerRef: "Superbalist ZA",
    slot: "Top",
    vibe: "Relaxed",
    wearCount30d: 5,
    decision: "Core Rotation",
    estResaleValue: 379,
    imageUrl:
      "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "100% Linen Relaxed Fit Trousers",
    brand: "Zara",
    retailerRef: "ZARA South Africa",
    slot: "Bottom",
    vibe: "Tailored",
    wearCount30d: 4,
    decision: "Core Rotation",
    estResaleValue: 999,
    imageUrl:
      "https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "Original Trucker Jacket",
    brand: "Levi's",
    retailerRef: "Levi's ZA",
    slot: "Layer",
    vibe: "Relaxed",
    wearCount30d: 3,
    decision: "Core Rotation",
    estResaleValue: 1499,
    imageUrl:
      "https://images.unsplash.com/photo-1576995853123-5a10305d93c0?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "550 Low-Top Sneaker",
    brand: "New Balance",
    retailerRef: "Lemkus / SA Retail",
    slot: "Footwear",
    vibe: "Relaxed",
    wearCount30d: 6,
    decision: "Core Rotation",
    estResaleValue: 2599,
    imageUrl:
      "https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=600&q=80",
  },
  {
    name: "ZW Collection Draped Midi Dress",
    brand: "Zara",
    retailerRef: "ZARA South Africa",
    slot: "Top",
    vibe: "Sculptural",
    wearCount30d: 1,
    decision: "Cash-Out Candidate",
    estResaleValue: 999,
    imageUrl:
      "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=600&q=80",
  },
];

const productsByGender: Record<
  Gender,
  Array<{ id: number; name: string; type: string; price: string; image: string }>
> = {
  women: [
    {
      id: 1,
      name: "Fluid Halter Dress",
      type: "Circular drop",
      price: "R1,450",
      image:
        "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: 2,
      name: "Contour Column Skirt",
      type: "Studio archive",
      price: "R980",
      image:
        "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: 3,
      name: "Silk Architecture Top",
      type: "Verified resale",
      price: "R860",
      image:
        "https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&w=900&q=85",
    },
  ],
  men: [
    {
      id: 4,
      name: "Deconstructed Blazer",
      type: "Circular drop",
      price: "R1,850",
      image:
        "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: 5,
      name: "Wide Pleat Trouser",
      type: "Studio archive",
      price: "R920",
      image:
        "https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85",
    },
    {
      id: 6,
      name: "Soft Structure Shirt",
      type: "Verified resale",
      price: "R740",
      image:
        "https://images.unsplash.com/photo-1506634572416-48cdfe530110?auto=format&fit=crop&w=900&q=85",
    },
  ],
};

const categoriesByGender: Record<Gender, Array<{ name: string; image: string }>> = {
  women: [
    {
      name: "New forms",
      image:
        "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=85",
    },
    {
      name: "Soft tailoring",
      image:
        "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85",
    },
    {
      name: "After dark",
      image:
        "https://images.unsplash.com/photo-1566206091558-7f218b696731?auto=format&fit=crop&w=900&q=85",
    },
  ],
  men: [
    {
      name: "Modern tailoring",
      image:
        "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85",
    },
    {
      name: "Utility refined",
      image:
        "https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=85",
    },
    {
      name: "Evening codes",
      image:
        "https://images.unsplash.com/photo-1598808503746-f34c53b9323e?auto=format&fit=crop&w=900&q=85",
    },
  ],
};

function inferSlotFromCategory(category: string): WardrobePiece["slot"] {
  const lower = category.toLowerCase();
  if (
    lower.includes("shoe") ||
    lower.includes("sneaker") ||
    lower.includes("boot") ||
    lower.includes("footwear")
  ) {
    return "Footwear";
  }
  if (
    lower.includes("trouser") ||
    lower.includes("pant") ||
    lower.includes("skirt") ||
    lower.includes("jean") ||
    lower.includes("bottom")
  ) {
    return "Bottom";
  }
  if (
    lower.includes("jacket") ||
    lower.includes("coat") ||
    lower.includes("blazer") ||
    lower.includes("outerwear") ||
    lower.includes("layer")
  ) {
    return "Layer";
  }
  return "Top";
}

function Icon({
  name,
  size = 20,
  filled = false,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
}) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m14 7 5 5-5 5" />
      </>
    ),
    bag: (
      <>
        <path d="M5 8h14l-1 12H6L5 8Z" />
        <path d="M9 8a3 3 0 0 1 6 0" />
      </>
    ),
    chevron: <path d="m7 10 5 5 5-5" />,
    heart: (
      <path d="M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 5.9l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.3 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    ),
    menu: (
      <>
        <path d="M4 8h16" />
        <path d="M4 16h16" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    x: (
      <>
        <path d="m6 6 12 12" />
        <path d="m18 6-12 12" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      height={size}
      viewBox="0 0 24 24"
      width={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    >
      {paths[name]}
    </svg>
  );
}

export default function App() {
  const [hasGeminiKey, setHasGeminiKey] = useState(false);

  const [mode, setMode] = useState<AppMode>("storefront");
  const [agentTab, setAgentTab] = useState<AgentTab>("scan");
  const [gender, setGender] = useState<Gender>("women");
  const [menuOpen, setMenuOpen] = useState(false);
  const [bag, setBag] = useState<BagLine[]>(() => loadStored<BagLine[]>("vera-bag", []));
  const [saved, setSaved] = useState<number[]>(() => loadStored<number[]>("vera-saved", []));
  const [panel, setPanel] = useState<Panel>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<{ ref: string; count: number; total: number } | null>(
    null
  );
  const [email, setEmail] = useState("");
  const [collection, setCollection] = useState<string | null>(null);
  const [sort, setSort] = useState<"featured" | "low" | "high">("featured");
  const [notice, setNotice] = useState("");

  // Live weather + Wardrobe state
  const [occasion, setOccasion] = useState<Occasion>("Everyday / Campus");
  const [liveWeather, setLiveWeather] = useState<LiveWeatherSnapshot | null>(null);
  const [isSyncingWeather, setIsSyncingWeather] = useState(false);
  const [wardrobe, setWardrobe] = useState<WardrobePiece[]>([]);
  const [isStylistRunning, setIsStylistRunning] = useState(false);
  const [stylistPlan, setStylistPlan] = useState<{
    output: WardrobeAgentOutput;
    liveAi: boolean;
  } | null>(null);

  // Full Clothing Review state
  const [reviewingPieceId, setReviewingPieceId] = useState<string | null>(null);
  const [activeReview, setActiveReview] = useState<{
    piece: WardrobePiece;
    review: ClothingReviewOutput;
    liveAi: boolean;
  } | null>(null);

  const [isReviewingDraft, setIsReviewingDraft] = useState(false);
  const [draftReview, setDraftReview] = useState<{
    review: ClothingReviewOutput;
    liveAi: boolean;
  } | null>(null);

  // Add / Upload wardrobe piece form state
  const [newName, setNewName] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newSlot, setNewSlot] = useState<WardrobePiece["slot"]>("Top");
  const [newVibe, setNewVibe] = useState<WardrobePiece["vibe"]>("Tailored");
  const [newWears, setNewWears] = useState("4");
  const [newValue, setNewValue] = useState("650");
  const [newDecision, setNewDecision] = useState<WardrobePiece["decision"]>("Core Rotation");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [isAutoDetectingPiece, setIsAutoDetectingPiece] = useState(false);

  // Vision & Negotiation Agent state
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [scanFileName, setScanFileName] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState("");
  const [draftListing, setDraftListing] = useState<ScanResult | null>(null);
  const [simulatedOffers, setSimulatedOffers] = useState<Record<string, string>>({});
  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);

  const [listings, setListings] = useState<ActiveListing[]>([
    {
      id: "demo-1",
      imageUrl:
        "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80",
      brand: "Zara",
      itemTitle: "Zara Faux Leather Biker Jacket - Black",
      category: "Outerwear",
      size: "M",
      fabric: "User-supplied / tag-verified on listing",
      condition: "Excellent",
      conditionNotes: "Ready for seller inspection notes.",
      suggestedPrice: 650,
      floorPrice: 520,
      compsRange: "R550 – R750",
      description:
        "Black moto biker jacket listed for resale with automated floor protection.",
      marketplaces: ["Yaga", "Facebook Marketplace"],
      agentReasoning: "Listed at R650 with a R520 floor price guardrail.",
      liveAi: false,
      status: "Offer Received",
      views: 48,
      offerAmount: 550,
      buyerMessage: "Hi! Can collect or arrange courier/escrow for R550?",
      agentNegotiation: {
        action: "READY_FOR_APPROVAL",
        agentReply: "Your offer of R550 meets the seller's threshold! Confirming availability.",
        reasoning: "Offer of R550 clears your R520 floor—ready for approval.",
      },
    },
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wardrobeUploadRef = useRef<HTMLInputElement | null>(null);
  const hero = HERO_IMAGES[gender];
  const products = productsByGender[gender];
  const categories = categoriesByGender[gender];
  const isWomen = gender === "women";
  const bagCount = bag.reduce((n, line) => n + line.qty, 0);
  const bagTotal = bag.reduce((sum, line) => sum + line.price * line.qty, 0);
  const visibleProducts = mood
    ? products.filter((p) => (MOOD_BY_PRODUCT[p.id] ?? []).includes(mood))
    : products;
  const allProducts = [...productsByGender.women, ...productsByGender.men];
  const savedProducts = saved
    .map((id) => allProducts.find((p) => p.id === id))
    .filter((p): p is (typeof allProducts)[number] => Boolean(p));
  const picks = collection
    ? [...(REAL_PICKS[collection] ?? [])].sort((a, b) =>
        sort === "low" ? a.price - b.price : sort === "high" ? b.price - a.price : 0
      )
    : [];

  function showToast(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  }

  useEffect(() => {
    let active = true;
    void fetchLiveWeather().then((snapshot) => {
      if (active) setLiveWeather(snapshot);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void isAiAvailable().then((ok) => {
      if (active) setHasGeminiKey(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("vera-bag", JSON.stringify(bag));
    } catch {
      /* storage unavailable: the bag still works for this visit */
    }
  }, [bag]);

  useEffect(() => {
    try {
      window.localStorage.setItem("vera-saved", JSON.stringify(saved));
    } catch {
      /* storage unavailable */
    }
  }, [saved]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPanel(null);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function selectGender(selection: Gender) {
    setGender(selection);
    setMood(null);
    setPanel(null);
    setMenuOpen(false);
    setMode("storefront");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addToBag(item: Omit<BagLine, "qty">) {
    setBag((prev) =>
      prev.some((line) => line.key === item.key)
        ? prev.map((line) => (line.key === item.key ? { ...line, qty: line.qty + 1 } : line))
        : [...prev, { ...item, qty: 1 }]
    );
    showToast(`${item.name} was added to your bag`);
  }

  function changeBagQty(key: string, delta: number) {
    setBag((prev) =>
      prev
        .map((line) => (line.key === key ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0)
    );
  }

  function removeFromBag(key: string) {
    setBag((prev) => prev.filter((line) => line.key !== key));
  }

  function placeOrder() {
    if (bag.length === 0) return;
    setLastOrder({
      ref: `VR-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      count: bagCount,
      total: bagTotal,
    });
    setBag([]);
    setPanel("ordered");
  }

  function goToSection(id: string) {
    const needsSwitch = mode !== "storefront";
    setMenuOpen(false);
    setPanel(null);
    if (needsSwitch) setMode("storefront");
    window.setTimeout(
      () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      needsSwitch ? 80 : 0
    );
  }

  function openCollection(name: string) {
    setCollection(name);
    setSort("featured");
    setMode("collection");
    setMenuOpen(false);
    setPanel(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToEdit() {
    setMode("storefront");
    window.setTimeout(
      () => document.getElementById("collection")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      80
    );
  }

  function chooseMood(name: string | null) {
    setMood(name);
  }

  function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      showToast("Enter a valid email address");
      return;
    }
    try {
      window.localStorage.setItem("vera-subscriber", value);
    } catch {
      /* storage unavailable */
    }
    setEmail("");
    showToast(`You're on the list, ${value}`);
  }

  function toggleSaved(id: number) {
    setSaved((items) =>
      items.includes(id) ? items.filter((item) => item !== id) : [...items, id]
    );
  }

  function openAgent(tab: AgentTab = "scan") {
    setMode("agent");
    setAgentTab(tab);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openWardrobe() {
    setMode("wardrobe");
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addPresetToWardrobe(preset: Omit<WardrobePiece, "id">) {
    const piece: WardrobePiece = {
      ...preset,
      id: `w-preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setWardrobe((prev) => [piece, ...prev]);
    setStylistPlan(null);
    showToast(`Added ${piece.brand} · ${piece.name} (R${piece.estResaleValue})`);
  }

  async function handleFullClothingReview(piece: WardrobePiece) {
    setReviewingPieceId(piece.id);
    const { result, liveAi } = await reviewGarmentWithAgent({
      name: piece.name,
      brand: piece.brand,
      slot: piece.slot,
      vibe: piece.vibe,
      wearCount30d: piece.wearCount30d,
      estResaleValue: piece.estResaleValue,
      weatherSummary: liveWeather?.summary,
    });
    setActiveReview({ piece, review: result, liveAi });
    setReviewingPieceId(null);
    showToast(`Completed full review for "${piece.name}"`);
  }

  async function handleReviewDraftListing() {
    if (!draftListing) return;
    setIsReviewingDraft(true);
    const { result, liveAi } = await reviewGarmentWithAgent({
      name: draftListing.itemTitle,
      brand: draftListing.brand,
      slot: draftListing.category,
      vibe: draftListing.condition,
      wearCount30d: 1,
      estResaleValue: draftListing.suggestedPrice,
      weatherSummary: liveWeather?.summary,
    });
    setDraftReview({ review: result, liveAi });
    setIsReviewingDraft(false);
    showToast(`Full review ready for "${draftListing.itemTitle}"`);
  }

  function moveDraftToWardrobe() {
    if (!draftListing) return;
    const newPiece: WardrobePiece = {
      id: `w-scan-${Date.now()}`,
      name: draftListing.itemTitle,
      brand: draftListing.brand,
      retailerRef: "Uploaded Scan",
      slot: inferSlotFromCategory(draftListing.category),
      vibe: "Tailored",
      wearCount30d: 1,
      decision:
        draftReview?.review.verdict === "Keep & Rotate"
          ? "Core Rotation"
          : "Restructure / Re-style",
      estResaleValue: draftListing.suggestedPrice,
      imageUrl: draftListing.imageUrl,
    };
    setWardrobe((prev) => [newPiece, ...prev]);
    setDraftListing(null);
    setDraftReview(null);
    setSelectedImage(null);
    setScanFileName("");
    setStylistPlan(null);
    setMode("wardrobe");
    showToast(`Added "${newPiece.name}" to your wardrobe`);
  }

  async function handleWardrobePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      const dataUrl = reader.result;
      setNewImageUrl(dataUrl);

      // Fill a clean default title from filename if empty so user isn't stuck
      const cleanStem = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
      if (!newName.trim() && cleanStem) {
        setNewName(cleanStem);
      }

      if (hasGeminiKey) {
        setIsAutoDetectingPiece(true);
        const { result, liveAi } = await scanGarmentWithAgent(dataUrl);
        if (liveAi) {
          setNewName(result.itemTitle);
          setNewBrand(result.brand);
          setNewSlot(inferSlotFromCategory(result.category));
          setNewValue(String(result.suggestedPrice));
        }
        setIsAutoDetectingPiece(false);
        showToast(liveAi ? "Photo attached & AI filled details" : `Attached "${file.name}"`);
      } else {
        showToast(`Attached "${file.name}" — enter brand & details below`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function handleAddWardrobePiece(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) {
      showToast("Enter a garment name or upload a photo first");
      return;
    }

    const piece: WardrobePiece = {
      id: `w-${Date.now()}`,
      name: newName.trim(),
      brand: newBrand.trim() || "Personal Edit",
      retailerRef: uploadedFileName ? `Upload (${uploadedFileName})` : "Manual Entry",
      slot: newSlot,
      vibe: newVibe,
      wearCount30d: Math.max(0, Number(newWears) || 0),
      decision: newDecision,
      estResaleValue: Math.max(50, Number(newValue) || 500),
      imageUrl: newImageUrl || DEFAULT_PIECE_IMAGE,
    };

    setWardrobe((prev) => [piece, ...prev]);
    setStylistPlan(null);
    setNewName("");
    setNewBrand("");
    setNewImageUrl("");
    setUploadedFileName("");
    showToast(`Added "${piece.name}" to your wardrobe`);
  }

  function removeWardrobePiece(id: string) {
    setWardrobe((prev) => prev.filter((p) => p.id !== id));
    if (activeReview?.piece.id === id) setActiveReview(null);
    setStylistPlan(null);
    showToast("Removed item from wardrobe");
  }

  function clearEntireWardrobe() {
    setWardrobe([]);
    setActiveReview(null);
    setStylistPlan(null);
    showToast("Wardrobe cleared");
  }

  async function syncWeatherAndStyle(nextOccasion = occasion) {
    setIsSyncingWeather(true);
    const snapshot = await fetchLiveWeather();
    setLiveWeather(snapshot);
    setIsSyncingWeather(false);

    if (wardrobe.length === 0) {
      showToast(`Weather synced: ${snapshot.temperatureC}°C · Add wardrobe pieces to style`);
      return;
    }

    setIsStylistRunning(true);
    const { result, liveAi } = await restructureWardrobeWithAgent({
      wardrobe,
      occasion: nextOccasion,
      weatherSummary: snapshot.summary,
    });
    setStylistPlan({ output: result, liveAi });
    setIsStylistRunning(false);
    showToast(`Styled for ${snapshot.temperatureC}°C (${snapshot.conditionLabel})`);
  }

  async function runStylistAgent(nextOccasion = occasion) {
    if (wardrobe.length === 0) {
      showToast("Add or upload at least one piece to your wardrobe first");
      return;
    }
    setIsStylistRunning(true);
    const weatherSummary = liveWeather?.summary ?? "22°C, mild & dry";
    const { result, liveAi } = await restructureWardrobeWithAgent({
      wardrobe,
      occasion: nextOccasion,
      weatherSummary,
    });
    setStylistPlan({ output: result, liveAi });
    setIsStylistRunning(false);
    showToast(
      liveAi
        ? "Gemini Stylist Agent restructured today's look"
        : "Stylist Agent built today's capsule look"
    );
  }

  function updateWardrobeDecision(id: string, decision: WardrobePiece["decision"]) {
    setWardrobe((prev) =>
      prev.map((piece) => (piece.id === id ? { ...piece, decision } : piece))
    );
    showToast(`Updated wardrobe status to "${decision}"`);
  }

  function movePieceToResale(piece: WardrobePiece) {
    const newListing: ActiveListing = {
      id: `wardrobe-${piece.id}-${Date.now()}`,
      imageUrl: piece.imageUrl,
      brand: piece.brand,
      itemTitle: piece.name,
      category: piece.slot,
      size: "Verify tag",
      fabric: "Verified from user wardrobe entry",
      condition: "Good",
      conditionNotes: `Logged ${piece.wearCount30d} wears in last 30d; flagged for cash-out.`,
      suggestedPrice: piece.estResaleValue,
      floorPrice: Math.round(piece.estResaleValue * 0.8),
      compsRange: `R${Math.round(piece.estResaleValue * 0.85)} – R${Math.round(
        piece.estResaleValue * 1.15
      )}`,
      description: `${piece.brand} — ${piece.name} moved from personal wardrobe for resale.`,
      marketplaces: ["Yaga", "Facebook Marketplace"],
      agentReasoning: `Priced at R${piece.estResaleValue} with an 80% floor guardrail.`,
      liveAi: false,
      status: "Active",
      views: 1,
    };
    setListings((prev) => [newListing, ...prev]);
    setWardrobe((prev) => prev.filter((item) => item.id !== piece.id));
    if (activeReview?.piece.id === piece.id) setActiveReview(null);
    setMode("agent");
    setAgentTab("queue");
    showToast(`Moved "${piece.name}" into Agent Queue`);
  }

  async function runAgentScan(imageUrl: string, fileLabel = "Uploaded garment") {
    setSelectedImage(imageUrl);
    setScanFileName(fileLabel);
    setDraftListing(null);
    setDraftReview(null);
    setIsAnalyzing(true);
    setAnalysisStep("Inspecting uploaded image & preparing draft...");

    const { result, liveAi } = await scanGarmentWithAgent(imageUrl);

    if (liveAi) {
      setDraftListing({
        id: `item-${Date.now()}`,
        imageUrl,
        liveAi: true,
        ...result,
      });
    } else {
      // Honest user-editable draft when offline / no Gemini key (no fabricated brand/price)
      const cleanName = fileLabel.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
      setDraftListing({
        id: `item-${Date.now()}`,
        imageUrl,
        liveAi: false,
        brand: "Brand (edit)",
        itemTitle: cleanName || "Uploaded Garment",
        category: "Apparel",
        size: "Check tag",
        fabric: "Check garment tag",
        condition: "Good",
        conditionNotes: "Add stitching, collar, or wear notes before publishing.",
        suggestedPrice: 500,
        floorPrice: 400,
        compsRange: "Set from listing comps",
        description: `${cleanName || "Garment"} uploaded for resale—edit brand, price, and notes below.`,
        marketplaces: ["Yaga", "Facebook Marketplace"],
        agentReasoning:
          "Set GEMINI_API_KEY on the server for automated vision valuation, or set your list & floor price manually.",
      });
    }

    setIsAnalyzing(false);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void runAgentScan(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function handlePublishListing() {
    if (!draftListing) return;
    const newActive: ActiveListing = {
      ...draftListing,
      status: "Active",
      views: 1,
    };
    setListings((prev) => [newActive, ...prev]);
    setDraftListing(null);
    setDraftReview(null);
    setSelectedImage(null);
    setScanFileName("");
    setAgentTab("queue");
    showToast(`${newActive.itemTitle} is now live in Agent Queue`);
  }

  async function handleSimulateBuyerOffer(item: ActiveListing) {
    const raw = simulatedOffers[item.id];
    const offerValue = Number(raw || Math.round(item.suggestedPrice * 0.72));
    if (!offerValue || offerValue <= 0) return;

    setNegotiatingId(item.id);
    const { result } = await evaluateOfferWithAgent({
      itemTitle: item.itemTitle,
      listedPrice: item.suggestedPrice,
      floorPrice: item.floorPrice,
      buyerOffer: offerValue,
      buyerMessage: `Hi! Would you take R${offerValue} today?`,
    });

    setListings((prev) =>
      prev.map((l) =>
        l.id === item.id
          ? {
              ...l,
              offerAmount: offerValue,
              buyerMessage: `Hi! Would you take R${offerValue} today?`,
              agentNegotiation: result,
              status: result.action === "AUTO_COUNTER" ? "Auto-Countered" : "Offer Received",
            }
          : l
      )
    );
    setNegotiatingId(null);
    showToast(
      result.action === "AUTO_COUNTER"
        ? `Guardrail Agent countered R${offerValue} → R${result.counterOffer}`
        : `Offer R${offerValue} cleared your floor!`
    );
  }

  function handleAcceptOffer(id: string) {
    setListings((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "Sold",
              soldPrice: item.offerAmount ?? item.suggestedPrice,
            }
          : item
      )
    );
    showToast(`Offer accepted — payout queued at ${Math.round(SELLER_SHARE * 100)}% seller share`);
  }

  // Prototype stand-in for the buyer saying yes to the guardrail's counter-offer.
  function handleBuyerAcceptsCounter(id: string) {
    const target = listings.find((l) => l.id === id);
    const counter = target?.agentNegotiation?.counterOffer;
    if (!target || target.status !== "Auto-Countered" || !counter) return;

    setListings((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: "Sold", soldPrice: counter } : item
      )
    );
    showToast(`Buyer accepted your R${counter} counter — payout queued`);
  }

  const soldItems = listings.filter((l) => l.status === "Sold");
  const totalEarned = soldItems.reduce(
    (sum, item) => sum + Math.round((item.soldPrice ?? item.suggestedPrice) * SELLER_SHARE),
    0
  );
  const potentialValue = listings
    .filter((l) => l.status !== "Sold")
    .reduce((sum, item) => sum + Math.round(item.suggestedPrice * SELLER_SHARE), 0);
  const activeResaleListings = listings.filter((l) => l.status !== "Sold");

  const coreAndRestyle = wardrobe.filter((p) => p.decision !== "Cash-Out Candidate");
  const findById = (id: string | undefined, slot: WardrobePiece["slot"]) =>
    wardrobe.find((w) => w.id === id) ??
    coreAndRestyle.find((p) => p.slot === slot) ??
    wardrobe.find((p) => p.slot === slot) ??
    null;

  const dailySlots: Array<{ label: WardrobePiece["slot"]; piece: WardrobePiece | null }> = [
    { label: "Top", piece: findById(stylistPlan?.output.selectedIds.topId, "Top") },
    { label: "Bottom", piece: findById(stylistPlan?.output.selectedIds.bottomId, "Bottom") },
    { label: "Layer", piece: findById(stylistPlan?.output.selectedIds.layerId, "Layer") },
    { label: "Footwear", piece: findById(stylistPlan?.output.selectedIds.footwearId, "Footwear") },
  ];

  const cashOutCandidatesValue = wardrobe
    .filter((p) => p.decision === "Cash-Out Candidate")
    .reduce((sum, p) => sum + p.estResaleValue, 0);

  return (
    <main className="min-h-screen w-full overflow-x-clip bg-[#f3f0e9] text-[#161616]">
      <div className="flex flex-wrap items-center justify-center gap-2 bg-[#1d32d5] px-4 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
        <span>VÉRA × ReThread · Weather Stylist · Clothing Review · Offer Guardrail</span>
        <span className="rounded bg-white/15 px-2 py-0.5 text-[9px]">
          {hasGeminiKey ? "Gemini API Key Active" : "Manual / Local Mode"}
        </span>
      </div>

      <header className="sticky top-0 z-40 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-[#f3f0e9]/95 px-4 py-2.5 backdrop-blur-md md:px-8 lg:px-12">
        <div className="flex items-center gap-3">
          <button className="lg:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Icon name="menu" size={22} />
          </button>

          <button
            className="font-display text-[25px] leading-none tracking-[-0.04em]"
            onClick={() => {
              setMode("storefront");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            VÉRA.
          </button>
        </div>

        <nav className="hidden items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.15em] lg:flex">
          <button
            className={`nav-link whitespace-nowrap ${
              mode === "storefront" && isWomen ? "text-[#1d32d5]" : "text-black/65"
            }`}
            onClick={() => selectGender("women")}
          >
            Women
          </button>
          <button
            className={`nav-link whitespace-nowrap ${
              mode === "storefront" && !isWomen ? "text-[#1d32d5]" : "text-black/65"
            }`}
            onClick={() => selectGender("men")}
          >
            Men
          </button>
          <button
            className={`nav-link whitespace-nowrap ${
              mode === "wardrobe" ? "text-[#1d32d5]" : "text-black/65"
            }`}
            onClick={openWardrobe}
          >
            Wardrobe ({wardrobe.length})
          </button>
          <button
            className={`nav-link whitespace-nowrap ${
              mode === "agent" ? "text-[#1d32d5]" : "text-black/65"
            }`}
            onClick={() => openAgent("scan")}
          >
            Closet Agent
          </button>
          <button className="nav-link whitespace-nowrap" onClick={() => goToSection("story")}>
            Journal
          </button>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openWardrobe}
            className={`border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition ${
              mode === "wardrobe"
                ? "border-[#1d32d5] bg-[#1d32d5] text-white"
                : "border-black/20 bg-white/80 text-[#161616] hover:border-black"
            }`}
          >
            {liveWeather ? `Daily · ${liveWeather.temperatureC}°C` : "Daily Wear"}
          </button>

          <button
            onClick={() => (mode === "agent" ? setMode("storefront") : openAgent("scan"))}
            className={`border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition ${
              mode === "agent"
                ? "border-[#1d32d5] bg-[#1d32d5] text-white"
                : "border-black/20 bg-white/80 text-[#161616] hover:border-black"
            }`}
          >
            {mode === "agent" ? "Storefront" : "Sell With AI"}
          </button>

          <button
            aria-label={`Saved items (${saved.length})`}
            className="relative p-1.5"
            onClick={() => setPanel("saved")}
          >
            <Icon name="heart" filled={saved.length > 0} />
            {saved.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-[#111] text-[9px] font-bold text-white">
                {saved.length}
              </span>
            )}
          </button>
          <button
            aria-label={`Shopping bag with ${bagCount} items`}
            className="relative p-1.5"
            onClick={() => setPanel("bag")}
          >
            <Icon name="bag" />
            <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-[#1d32d5] text-[9px] font-bold text-white">
              {bagCount}
            </span>
          </button>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#1d32d5] p-6 text-white lg:hidden">
          <div className="flex items-center justify-between">
            <span className="font-display text-[28px]">VÉRA.</span>
            <button aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <Icon name="x" size={26} />
            </button>
          </div>
          <nav className="mt-14 flex flex-col gap-3 font-display text-4xl tracking-[-0.03em]">
            <button className="w-fit text-left" onClick={() => selectGender("women")}>
              Women
            </button>
            <button className="w-fit text-left" onClick={() => selectGender("men")}>
              Men
            </button>
            <button className="w-fit text-left" onClick={openWardrobe}>
              Wardrobe ({wardrobe.length})
            </button>
            <button className="w-fit text-left" onClick={() => openAgent("scan")}>
              Closet Agent
            </button>
            <button className="w-fit text-left" onClick={() => goToSection("story")}>
              Journal
            </button>
          </nav>
        </div>
      )}

      {mode === "wardrobe" && (
        <section className="px-4 py-8 md:px-8 lg:px-12">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-col justify-between gap-4 border-b border-black/15 pb-5 md:flex-row md:items-end">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1d32d5]">
                  Personal Wardrobe · SA Brand Presets &amp; Photo Upload
                </p>
                <h1 className="font-display mt-1 text-3xl tracking-[-0.04em] sm:text-5xl">
                  Your Wardrobe &amp; Today&apos;s Look
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => void syncWeatherAndStyle()}
                  disabled={isSyncingWeather}
                  className="inline-flex items-center gap-1.5 border border-black/20 bg-white/85 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] hover:border-black"
                >
                  <CloudSun className="h-3.5 w-3.5 text-[#1d32d5]" />
                  {isSyncingWeather
                    ? "Syncing..."
                    : liveWeather
                    ? `${liveWeather.temperatureC}°C · ${liveWeather.conditionLabel}`
                    : "Sync Weather"}
                </button>
                <button
                  onClick={() => void runStylistAgent()}
                  disabled={isStylistRunning || wardrobe.length === 0}
                  className="inline-flex items-center gap-1.5 bg-[#111] px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white hover:bg-[#1d32d5] disabled:opacity-45"
                >
                  {isStylistRunning ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" />
                  )}
                  {isStylistRunning ? "Styling..." : "Run Stylist Agent"}
                </button>
                {wardrobe.length > 0 && (
                  <button
                    onClick={clearEntireWardrobe}
                    className="inline-flex items-center gap-1 border border-black/20 bg-white/80 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-black/75 hover:border-black hover:text-black"
                  >
                    <Trash2 className="h-3 w-3" /> Clear All
                  </button>
                )}
              </div>
            </div>

            {/* Grounded SA Retail Brand Presets */}
            <div className="border border-black/15 bg-white/75 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1d32d5]">
                  Quick-Add From SA Brand Reference List (ZAR)
                </p>
                <span className="text-[10px] text-black/55">
                  H&amp;M · Zara · Levi&apos;s · New Balance
                </span>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {SA_BRAND_PRESETS.map((preset) => (
                  <button
                    key={`${preset.brand}-${preset.name}`}
                    type="button"
                    onClick={() => addPresetToWardrobe(preset)}
                    className="flex flex-col justify-between border border-black/15 bg-[#f3f0e9] p-3 text-left transition hover:border-[#1d32d5]"
                  >
                    <div>
                      <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#1d32d5]">
                        {preset.brand} · {preset.slot}
                      </span>
                      <p className="mt-1 line-clamp-2 text-xs font-bold leading-snug">
                        {preset.name}
                      </p>
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-black/70">
                      R{preset.estResaleValue} · + Add
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Full Clothing Review Card (Wardrobe) */}
            {activeReview && (
              <div className="space-y-4 border-2 border-[#1d32d5] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <img
                      src={activeReview.piece.imageUrl}
                      alt={activeReview.piece.name}
                      className="h-16 w-16 shrink-0 border border-black/15 object-cover"
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1d32d5]">
                        Full Clothing Review · Score {activeReview.review.overallScore}/100 ·{" "}
                        {activeReview.liveAi ? "Gemini API" : "Structured Audit"}
                      </span>
                      <h2 className="font-display truncate text-2xl tracking-[-0.03em] sm:text-3xl">
                        {activeReview.review.garmentName}
                      </h2>
                      <p className="text-xs font-semibold text-black/70">
                        Verdict: <strong>{activeReview.review.verdict}</strong> —{" "}
                        {activeReview.review.summary}
                      </p>
                    </div>
                  </div>
                  <button
                    aria-label="Close clothing review"
                    onClick={() => setActiveReview(null)}
                    className="border border-black/15 p-1.5 text-black/60 hover:text-black"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="bg-[#f3f0e9] p-3.5 text-xs leading-relaxed">
                    <p className="font-bold uppercase tracking-[0.12em] text-[#1d32d5]">
                      Silhouette &amp; Proportions
                    </p>
                    <p className="mt-1 text-black/80">{activeReview.review.silhouetteReview}</p>
                  </div>
                  <div className="bg-[#f3f0e9] p-3.5 text-xs leading-relaxed">
                    <p className="font-bold uppercase tracking-[0.12em] text-[#1d32d5]">
                      Fabric &amp; Construction
                    </p>
                    <p className="mt-1 text-black/80">
                      {activeReview.review.fabricConstructionReview}
                    </p>
                  </div>
                  <div className="bg-[#f3f0e9] p-3.5 text-xs leading-relaxed">
                    <p className="font-bold uppercase tracking-[0.12em] text-[#1d32d5]">
                      Fit &amp; Versatility
                    </p>
                    <p className="mt-1 text-black/80">
                      {activeReview.review.fitVersatilityReview}
                    </p>
                  </div>
                  <div className="bg-[#f3f0e9] p-3.5 text-xs leading-relaxed">
                    <p className="font-bold uppercase tracking-[0.12em] text-[#1d32d5]">
                      Cost-Per-Wear &amp; Value
                    </p>
                    <p className="mt-1 text-black/80">{activeReview.review.costPerWearNote}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111] p-4 text-xs text-white">
                  <p className="max-w-2xl leading-relaxed text-white/85">
                    <strong className="uppercase tracking-[0.12em] text-emerald-300">
                      Restyle Prescription:{" "}
                    </strong>
                    {activeReview.review.restylePrescription}
                  </p>
                  <button
                    onClick={() => movePieceToResale(activeReview.piece)}
                    className="bg-[#1d32d5] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white hover:bg-white hover:text-black"
                  >
                    Move to Resale (R{activeReview.piece.estResaleValue})
                  </button>
                </div>
              </div>
            )}

            {/* Add or Upload Garment Form with Live Photo Preview */}
            <form
              onSubmit={handleAddWardrobePiece}
              className="space-y-4 border border-black/15 bg-white/85 p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#1d32d5]">
                  <Plus className="h-3.5 w-3.5" /> Add or Upload a Piece to Your Wardrobe
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={wardrobeUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleWardrobePhotoUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => wardrobeUploadRef.current?.click()}
                    className="inline-flex items-center gap-1.5 border border-black/20 bg-[#f3f0e9] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] hover:border-black"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#1d32d5]" />
                    {isAutoDetectingPiece
                      ? "Reading Photo..."
                      : newImageUrl
                      ? "Replace Photo"
                      : "Choose Photo File"}
                  </button>
                  {newImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewImageUrl("");
                        setUploadedFileName("");
                      }}
                      className="border border-black/15 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-black/65 hover:text-black"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>

              {newImageUrl && (
                <div className="flex items-center gap-3.5 border border-black/15 bg-[#f3f0e9] p-3">
                  <img
                    src={newImageUrl}
                    alt="Uploaded garment preview"
                    className="h-16 w-16 shrink-0 border border-black/15 object-cover"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-bold text-[#1d32d5]">Photo Attached</p>
                    <p className="truncate text-black/70">
                      {uploadedFileName || "Selected image file"}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <label className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65 lg:col-span-2">
                  Garment Name
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Linen Relaxed Shirt"
                    className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-3 py-2 text-xs font-semibold text-black outline-none focus:border-[#1d32d5]"
                  />
                </label>

                <label className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65">
                  Brand
                  <input
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    placeholder="e.g. Zara / H&M / Levi's"
                    className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-3 py-2 text-xs font-semibold text-black outline-none focus:border-[#1d32d5]"
                  />
                </label>

                <label className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65">
                  Slot
                  <select
                    value={newSlot}
                    onChange={(e) => setNewSlot(e.target.value as WardrobePiece["slot"])}
                    className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-2.5 py-2 text-xs font-semibold text-black outline-none"
                  >
                    <option value="Top">Top</option>
                    <option value="Layer">Layer</option>
                    <option value="Bottom">Bottom</option>
                    <option value="Footwear">Footwear</option>
                  </select>
                </label>

                <label className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65">
                  Vibe
                  <select
                    value={newVibe}
                    onChange={(e) => setNewVibe(e.target.value as WardrobePiece["vibe"])}
                    className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-2.5 py-2 text-xs font-semibold text-black outline-none"
                  >
                    <option value="Tailored">Tailored</option>
                    <option value="Relaxed">Relaxed</option>
                    <option value="Sculptural">Sculptural</option>
                    <option value="Statement">Statement</option>
                  </select>
                </label>

                <label className="min-w-0 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65">
                  Est. Value (R)
                  <input
                    type="number"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-3 py-2 text-xs font-semibold text-black outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold uppercase tracking-[0.14em] text-black/65">
                  <label className="flex items-center gap-2">
                    Wears (30d):
                    <input
                      type="number"
                      min={0}
                      value={newWears}
                      onChange={(e) => setNewWears(e.target.value)}
                      className="w-16 border border-black/15 bg-[#f3f0e9] px-2 py-1 text-xs font-semibold text-black outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Role:
                    <select
                      value={newDecision}
                      onChange={(e) =>
                        setNewDecision(e.target.value as WardrobePiece["decision"])
                      }
                      className="border border-black/15 bg-[#f3f0e9] px-2.5 py-1 text-xs font-semibold text-black outline-none"
                    >
                      <option value="Core Rotation">Core Rotation</option>
                      <option value="Restructure / Re-style">Restructure / Re-style</option>
                      <option value="Cash-Out Candidate">Cash-Out Candidate</option>
                    </select>
                  </label>
                </div>

                <button
                  type="submit"
                  className="bg-[#1d32d5] px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white transition hover:bg-[#111]"
                >
                  Add Piece to Wardrobe
                </button>
              </div>
            </form>

            {/* Daily Wear Builder & Restructure Audit */}
            <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="min-w-0 space-y-4 border border-black/15 bg-white/85 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#1d32d5]">
                    <Calendar className="h-3.5 w-3.5" /> Daily Fashion Wear Plan
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        "Everyday / Campus",
                        "Smart Casual / Studio",
                        "Evening / Event",
                      ] as Occasion[]
                    ).map((occ) => (
                      <button
                        key={occ}
                        onClick={() => {
                          setOccasion(occ);
                          void runStylistAgent(occ);
                        }}
                        className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                          occasion === occ
                            ? "bg-[#1d32d5] text-white"
                            : "bg-[#f3f0e9] text-black/70 hover:text-black"
                        }`}
                      >
                        {occ}
                      </button>
                    ))}
                  </div>
                </div>

                <h2 className="font-display text-2xl tracking-[-0.03em] sm:text-3xl">
                  {stylistPlan?.output.headline ??
                    `${occasion} — ${liveWeather?.summary ?? "22°C, mild & dry"}`}
                </h2>
                {stylistPlan && (
                  <p className="text-xs leading-relaxed text-black/75">
                    {stylistPlan.output.stylingNote}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {dailySlots.map(({ label, piece }) => (
                    <div
                      key={label}
                      className="flex min-w-0 flex-col justify-between border border-black/10 bg-[#f3f0e9] p-2.5 text-xs"
                    >
                      {piece ? (
                        <>
                          <img
                            src={piece.imageUrl}
                            alt={piece.name}
                            className="mb-2 h-24 w-full object-cover"
                          />
                          <div>
                            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#1d32d5]">
                              {label}
                            </span>
                            <p className="mt-0.5 line-clamp-2 font-bold leading-snug">
                              {piece.brand} · {piece.name}
                            </p>
                          </div>
                        </>
                      ) : (
                        <div className="flex h-36 flex-col justify-center text-center text-black/45">
                          <span className="text-[9px] font-bold uppercase tracking-[0.16em]">
                            {label}
                          </span>
                          <p className="mt-1 text-[11px]">Add {label.toLowerCase()} above</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {stylistPlan?.output.restyleTips && stylistPlan.output.restyleTips.length > 0 && (
                  <div className="space-y-2 border-t border-black/10 pt-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1d32d5]">
                      Restyle Recommendations
                    </p>
                    {stylistPlan.output.restyleTips.map((tip) => (
                      <div
                        key={tip.pieceId}
                        className="border border-black/10 bg-[#f3f0e9] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong>{tip.pieceName}</strong>
                          <span className="bg-black px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white">
                            {tip.keepOrSellVerdict}
                          </span>
                        </div>
                        <p className="mt-1 text-black/75">{tip.pairingSuggestion}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-col justify-between border border-black/15 bg-[#111] p-5 text-white sm:p-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                    <Shirt className="h-3.5 w-3.5" /> Wardrobe Summary
                  </span>
                  <h2 className="font-display mt-2 text-2xl sm:text-3xl">
                    Cash-out candidates: R{cashOutCandidatesValue}
                  </h2>
                  <p className="mt-2 text-xs leading-5 text-white/75">
                    Add items from the SA brand presets or upload your own photo file, then run
                    the Stylist Agent or open Full Review on any piece.
                  </p>
                </div>

                <div className="mt-6 space-y-2 border-t border-white/15 pt-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-white/65">Total Pieces</span>
                    <span className="font-bold">{wardrobe.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Core Rotation</span>
                    <span className="font-bold">
                      {wardrobe.filter((p) => p.decision === "Core Rotation").length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Restructure / Re-style</span>
                    <span className="font-bold">
                      {wardrobe.filter((p) => p.decision === "Restructure / Re-style").length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/65">Cash-Out Value</span>
                    <span className="font-bold text-emerald-300">R{cashOutCandidatesValue}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Wardrobe Grid */}
            <div className="space-y-4">
              <h3 className="font-display text-2xl tracking-[-0.03em] sm:text-3xl">
                Your Wardrobe Pieces ({wardrobe.length})
              </h3>

              {wardrobe.length === 0 ? (
                <div className="border border-dashed border-black/25 bg-white/70 p-8 text-center">
                  <p className="font-display text-2xl">Your wardrobe is empty.</p>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-black/65">
                    Click a brand preset above or upload a garment photo to start building your
                    wardrobe.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {wardrobe.map((piece) => (
                    <div
                      key={piece.id}
                      className="flex min-w-0 flex-col justify-between border border-black/15 bg-white/85 p-4"
                    >
                      <div className="flex gap-3.5">
                        <img
                          src={piece.imageUrl}
                          alt={piece.name}
                          className="h-20 w-20 shrink-0 border border-black/10 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-[#1d32d5]">
                              {piece.brand} · {piece.slot}
                            </span>
                            <button
                              aria-label={`Remove ${piece.name}`}
                              onClick={() => removeWardrobePiece(piece.id)}
                              className="shrink-0 text-black/45 hover:text-black"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <h4 className="mt-0.5 line-clamp-2 text-sm font-bold">{piece.name}</h4>
                          <p className="mt-0.5 text-xs text-black/65">
                            {piece.wearCount30d} wears/30d · R{piece.estResaleValue} · {piece.retailerRef}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-black/10 pt-3">
                        <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-black/60">
                          Wardrobe Role
                          <select
                            value={piece.decision}
                            onChange={(e) =>
                              updateWardrobeDecision(
                                piece.id,
                                e.target.value as WardrobePiece["decision"]
                              )
                            }
                            className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-2.5 py-1.5 text-xs font-semibold text-black outline-none"
                          >
                            <option value="Core Rotation">Core Rotation</option>
                            <option value="Restructure / Re-style">Restructure / Re-style</option>
                            <option value="Cash-Out Candidate">Cash-Out Candidate</option>
                          </select>
                        </label>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => void handleFullClothingReview(piece)}
                            disabled={reviewingPieceId === piece.id}
                            className="inline-flex items-center justify-center gap-1 border border-black/25 bg-[#f3f0e9] py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-black transition hover:border-black"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#1d32d5]" />
                            {reviewingPieceId === piece.id ? "Reviewing..." : "Full Review"}
                          </button>
                          <button
                            onClick={() => movePieceToResale(piece)}
                            className="bg-[#111] py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-white transition hover:bg-[#1d32d5]"
                          >
                            Sell (R{piece.estResaleValue})
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {mode === "agent" && (
        <section className="px-4 py-8 md:px-8 lg:px-12">
          <div className="mx-auto max-w-5xl">
            <div className="flex flex-col justify-between gap-4 border-b border-black/15 pb-5 md:flex-row md:items-end">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1d32d5]">
                  Upload Scan · Clothing Review · Offer Guardrail
                </p>
                <h1 className="font-display mt-1 text-3xl tracking-[-0.04em] sm:text-5xl">
                  ReThread Agent Workspace
                </h1>
              </div>

              <div className="inline-flex flex-wrap border border-black/15 bg-white/75 p-1">
                {(
                  [
                    ["scan", "Upload & Scan"],
                    ["queue", `Queue (${listings.length})`],
                    ["earnings", `Cash-Out (R${totalEarned})`],
                  ] as Array<[AgentTab, string]>
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    onClick={() => setAgentTab(tabKey)}
                    className={`px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition ${
                      agentTab === tabKey
                        ? "bg-[#1d32d5] text-white"
                        : "text-black/65 hover:text-black"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {agentTab === "scan" && (
              <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
                <div className="min-w-0 space-y-5">
                  {!selectedImage && !isAnalyzing && !draftListing && (
                    <div className="border border-black/15 bg-white/85 p-5 sm:p-6">
                      <span className="inline-flex items-center gap-1.5 bg-[#1d32d5]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d32d5]">
                        <Sparkles className="h-3.5 w-3.5" /> Garment Photo Intake
                      </span>
                      <h2 className="font-display mt-3 text-2xl tracking-[-0.03em] sm:text-3xl">
                        Upload a garment photo to review or list.
                      </h2>
                      <p className="mt-2 text-sm leading-6 text-black/70">
                        Select an image from your device to preview it, run a full clothing
                        review, or set your ZAR list and floor price for the negotiation queue.
                      </p>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />

                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-6 flex w-full items-center justify-center gap-2 bg-[#111] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#1d32d5]"
                      >
                        <Camera className="h-4 w-4" />
                        Upload Garment Photo
                      </button>
                    </div>
                  )}

                  {isAnalyzing && selectedImage && (
                    <div className="border border-black/15 bg-white/85 p-6 text-center">
                      <img
                        src={selectedImage}
                        alt="Uploaded garment"
                        className="mx-auto h-44 w-44 border border-black/15 object-cover"
                      />
                      <p className="mt-2 text-xs text-black/60">{scanFileName}</p>
                      <div className="mt-3 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#1d32d5]">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>{analysisStep}</span>
                      </div>
                    </div>
                  )}

                  {draftListing && !isAnalyzing && (
                    <div className="space-y-4 border border-black/15 bg-white/85 p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#1d32d5]">
                          <CheckCircle2 className="h-4 w-4" />{" "}
                          {draftListing.liveAi ? "Gemini Vision Draft" : "Uploaded Photo Draft"}
                        </span>
                        <button
                          onClick={() => {
                            setDraftListing(null);
                            setDraftReview(null);
                            setSelectedImage(null);
                            setScanFileName("");
                          }}
                          className="text-xs underline"
                        >
                          Clear / Upload Another
                        </button>
                      </div>

                      <div className="flex flex-col gap-4 sm:flex-row">
                        <img
                          src={draftListing.imageUrl}
                          alt={draftListing.itemTitle}
                          className="h-28 w-28 shrink-0 border border-black/15 object-cover"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="truncate text-[11px] text-black/55">{scanFileName}</p>
                          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-black/60">
                            Brand
                            <input
                              value={draftListing.brand}
                              onChange={(e) =>
                                setDraftListing({ ...draftListing, brand: e.target.value })
                              }
                              className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-2.5 py-1.5 text-xs font-bold text-black outline-none"
                            />
                          </label>
                          <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-black/60">
                            Item Title
                            <input
                              value={draftListing.itemTitle}
                              onChange={(e) =>
                                setDraftListing({ ...draftListing, itemTitle: e.target.value })
                              }
                              className="mt-1 w-full border border-black/15 bg-[#f3f0e9] px-2.5 py-1.5 text-xs font-bold text-black outline-none"
                            />
                          </label>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="border border-black/15 bg-[#f3f0e9] p-3 text-xs">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-black/60">
                            List Price (R)
                          </span>
                          <input
                            type="number"
                            value={draftListing.suggestedPrice}
                            onChange={(e) =>
                              setDraftListing({
                                ...draftListing,
                                suggestedPrice: Number(e.target.value),
                              })
                            }
                            className="mt-1 w-full bg-transparent text-base font-bold outline-none"
                          />
                        </label>

                        <label className="border border-[#1d32d5]/40 bg-[#f3f0e9] p-3 text-xs">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#1d32d5]">
                            Floor Price (R)
                          </span>
                          <input
                            type="number"
                            value={draftListing.floorPrice}
                            onChange={(e) =>
                              setDraftListing({
                                ...draftListing,
                                floorPrice: Number(e.target.value),
                              })
                            }
                            className="mt-1 w-full bg-transparent text-base font-bold outline-none"
                          />
                        </label>
                      </div>

                      <textarea
                        rows={3}
                        value={draftListing.description}
                        onChange={(e) =>
                          setDraftListing({ ...draftListing, description: e.target.value })
                        }
                        className="w-full border border-black/15 bg-[#f3f0e9] p-3 text-xs leading-relaxed outline-none focus:border-[#1d32d5]"
                      />

                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewDraftListing()}
                          disabled={isReviewingDraft}
                          className="flex items-center justify-center gap-2 border border-black bg-[#f3f0e9] px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-black transition hover:bg-black hover:text-white"
                        >
                          <ClipboardCheck className="h-4 w-4 text-[#1d32d5]" />
                          {isReviewingDraft ? "Reviewing..." : "Full Clothing Review"}
                        </button>

                        <button
                          type="button"
                          onClick={handlePublishListing}
                          className="flex items-center justify-center gap-2 bg-[#1d32d5] px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white transition hover:bg-[#111]"
                        >
                          Publish to Queue <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>

                      {draftReview && (
                        <div className="space-y-3 border-2 border-[#1d32d5] bg-[#f3f0e9] p-4 text-xs">
                          <div className="flex items-start justify-between gap-2 border-b border-black/10 pb-2.5">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d32d5]">
                                Full Clothing Review · Score {draftReview.review.overallScore}/100
                              </span>
                              <p className="mt-0.5 font-bold">
                                Verdict: {draftReview.review.verdict} —{" "}
                                {draftReview.review.summary}
                              </p>
                            </div>
                            <button
                              aria-label="Close draft review"
                              onClick={() => setDraftReview(null)}
                              className="p-1 text-black/60 hover:text-black"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <div className="bg-white p-2.5">
                              <p className="font-bold uppercase tracking-[0.1em] text-[#1d32d5]">
                                Silhouette
                              </p>
                              <p className="mt-1 text-black/80">
                                {draftReview.review.silhouetteReview}
                              </p>
                            </div>
                            <div className="bg-white p-2.5">
                              <p className="font-bold uppercase tracking-[0.1em] text-[#1d32d5]">
                                Fabric &amp; Build
                              </p>
                              <p className="mt-1 text-black/80">
                                {draftReview.review.fabricConstructionReview}
                              </p>
                            </div>
                            <div className="bg-white p-2.5">
                              <p className="font-bold uppercase tracking-[0.1em] text-[#1d32d5]">
                                Fit &amp; Weather
                              </p>
                              <p className="mt-1 text-black/80">
                                {draftReview.review.fitVersatilityReview}
                              </p>
                            </div>
                            <div className="bg-white p-2.5">
                              <p className="font-bold uppercase tracking-[0.1em] text-[#1d32d5]">
                                Value &amp; Wear
                              </p>
                              <p className="mt-1 text-black/80">
                                {draftReview.review.costPerWearNote}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111] p-3 text-white">
                            <p className="max-w-sm text-[11px] text-white/85">
                              <strong className="text-emerald-300">Restyle Note: </strong>
                              {draftReview.review.restylePrescription}
                            </p>
                            <button
                              type="button"
                              onClick={moveDraftToWardrobe}
                              className="bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-black hover:bg-[#1d32d5] hover:text-white"
                            >
                              Keep in Wardrobe Instead
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-4 border border-black/15 bg-[#111] p-5 text-white sm:p-6">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                      Queue &amp; Payout Overview
                    </span>
                    <button
                      onClick={() => setAgentTab("queue")}
                      className="text-[10px] font-bold uppercase tracking-[0.16em] underline"
                    >
                      Open Queue
                    </button>
                  </div>
                  <p className="font-display text-3xl">
                    Est. Net Payout: R{potentialValue + totalEarned}
                  </p>
                  <p className="text-xs leading-5 text-white/75">
                    Buyer offers below your floor price are automatically countered; offers at or
                    above your floor price appear in your queue for approval.
                  </p>
                  <div className="space-y-3 pt-2">
                    {listings.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 border border-white/15 bg-white/5 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{item.itemTitle}</p>
                          <p className="text-[11px] text-white/65">
                            R{item.suggestedPrice} · Floor R{item.floorPrice}
                          </p>
                        </div>
                        <span className="shrink-0 bg-[#1d32d5] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]">
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {agentTab === "queue" && (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {listings.map((item) => (
                  <div
                    key={item.id}
                    className="min-w-0 space-y-3 border border-black/15 bg-white/85 p-4"
                  >
                    <div className="flex gap-3.5">
                      <img
                        src={item.imageUrl}
                        alt={item.itemTitle}
                        className="h-20 w-20 shrink-0 border border-black/10 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="bg-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
                            {item.status}
                          </span>
                          <span className="text-xs text-black/60">{item.views} views</span>
                        </div>
                        <h3 className="mt-1.5 truncate text-sm font-bold">{item.itemTitle}</h3>
                        <p className="mt-0.5 text-xs text-black/65">
                          Listed <strong>R{item.suggestedPrice}</strong> · Floor R{item.floorPrice}
                        </p>
                      </div>
                    </div>

                    {item.status !== "Sold" && (
                      <div className="flex items-center gap-2 border-t border-black/10 pt-2.5">
                        <input
                          type="number"
                          placeholder={`Test offer (e.g. ${item.floorPrice - 80})`}
                          value={simulatedOffers[item.id] ?? ""}
                          onChange={(e) =>
                            setSimulatedOffers((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="w-full min-w-0 border border-black/15 bg-[#f3f0e9] px-2.5 py-1.5 text-xs outline-none"
                        />
                        <button
                          onClick={() => void handleSimulateBuyerOffer(item)}
                          disabled={negotiatingId === item.id}
                          className="shrink-0 bg-[#111] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white hover:bg-[#1d32d5]"
                        >
                          {negotiatingId === item.id ? "Checking..." : "Test Offer"}
                        </button>
                      </div>
                    )}

                    {item.agentNegotiation && item.status !== "Sold" && (
                      <div className="space-y-2 border border-[#1d32d5]/25 bg-[#f3f0e9] p-3 text-xs">
                        <div className="flex items-start gap-2">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1d32d5]" />
                          <div>
                            <p className="font-bold">
                              {item.agentNegotiation.action === "AUTO_COUNTER"
                                ? `Guardrail Auto-Countered → R${item.agentNegotiation.counterOffer}`
                                : `Offer R${item.offerAmount} Approved by Guardrail`}
                            </p>
                            <p className="mt-0.5 text-black/75">
                              {item.agentNegotiation.reasoning}
                            </p>
                          </div>
                        </div>

                        {item.status === "Offer Received" && item.offerAmount && (
                          <button
                            onClick={() => handleAcceptOffer(item.id)}
                            className="w-full bg-[#1d32d5] py-2 text-[11px] font-bold uppercase tracking-[0.15em] text-white transition hover:bg-[#111]"
                          >
                            Accept R{item.offerAmount} (Net R{Math.round(item.offerAmount * SELLER_SHARE)})
                          </button>
                        )}

                        {item.status === "Auto-Countered" &&
                          item.agentNegotiation.counterOffer !== undefined && (
                            <div className="space-y-1.5">
                              <p className="text-black/60">
                                Waiting for the buyer to answer your R
                                {item.agentNegotiation.counterOffer} counter.
                              </p>
                              <button
                                onClick={() => handleBuyerAcceptsCounter(item.id)}
                                className="w-full border border-[#1d32d5] py-2 text-[11px] font-bold uppercase tracking-[0.15em] text-[#1d32d5] transition hover:bg-[#1d32d5] hover:text-white"
                              >
                                Simulate buyer accepting R{item.agentNegotiation.counterOffer} (Net R
                                {Math.round(item.agentNegotiation.counterOffer * SELLER_SHARE)})
                              </button>
                            </div>
                          )}
                      </div>
                    )}

                    {item.status === "Sold" && (
                      <div className="flex items-center justify-between bg-[#111] px-3 py-2 text-xs text-white">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <PackageCheck className="h-4 w-4" /> Sold
                        </span>
                        <span className="font-bold">
                          +R{Math.round((item.soldPrice ?? item.suggestedPrice) * SELLER_SHARE)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {agentTab === "earnings" && (
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                <div className="border border-black/15 bg-[#111] p-6 text-white">
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                    Net Cash-Out Earned (88% Share)
                  </span>
                  <p className="font-display mt-2 text-5xl">R{totalEarned}</p>
                  <p className="mt-2 text-xs text-white/75">
                    Projected active queue payout: <strong>R{potentialValue}</strong>
                  </p>
                </div>

                <div className="space-y-2 border border-black/15 bg-white/85 p-6 text-xs leading-6 text-black/75">
                  <h2 className="font-display text-2xl text-black">Payout &amp; Pricing Notes</h2>
                  <p>• Seller payout calculation uses an 88% net share (12% platform fee).</p>
                  <p>• Preset ZAR reference figures reflect South African retail listings.</p>
                  <p>• Set GEMINI_API_KEY in your Vercel project settings to enable live Gemini calls.</p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {mode === "collection" && collection && (
        <section className="px-4 py-10 md:px-8 lg:px-12" aria-labelledby="collection-title">
          <button
            onClick={backToEdit}
            className="mb-8 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-black/70 hover:text-black"
          >
            <span className="rotate-180">
              <Icon name="arrow" size={16} />
            </span>
            Back to the edit
          </button>

          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#1d32d5]">
            Shop by mood · {isWomen ? "Womenswear" : "Menswear"}
          </p>
          <h1
            id="collection-title"
            className="font-display text-5xl leading-[0.95] tracking-[-0.04em] sm:text-7xl"
          >
            {collection}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-black/65">
            Real pieces from South African retailers. Prices are in rand as last seen on each
            store&apos;s page (looked up 12 Dec 2026) and can change, so check the store before you
            buy.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-y border-black/10 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em]">
              {picks.length} {picks.length === 1 ? "piece" : "pieces"}
            </span>
            <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em]">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "featured" | "low" | "high")}
                className="border border-black/20 bg-white/80 px-2 py-1.5 text-xs normal-case tracking-normal outline-none focus:border-black"
              >
                <option value="featured">Featured</option>
                <option value="low">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </select>
            </label>
          </div>

          {picks.length === 0 && (
            <p className="py-12 text-sm text-black/60">No pieces listed for this mood yet.</p>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {picks.map((item) => (
              <article
                className="flex flex-col justify-between gap-6 border border-black/15 bg-white/70 p-5"
                key={`${item.store}-${item.name}`}
              >
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1d32d5]">
                    {item.store}
                  </p>
                  <h2 className="mt-2 font-display text-2xl leading-tight">{item.name}</h2>
                  <p className="mt-1.5 text-sm text-black/60">{item.detail}</p>
                </div>
                <div>
                  <p className="font-display text-3xl">
                    {item.priceLabel}
                    {item.was && (
                      <span className="ml-2 text-sm text-black/45 line-through">{item.was}</span>
                    )}
                  </p>
                  {item.listingOnly && (
                    <p className="mt-1 text-xs text-black/50">
                      Opens the store&apos;s listing page. Find this piece by name.
                    </p>
                  )}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex w-full items-center justify-center gap-2 bg-[#111] py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white transition hover:bg-[#1d32d5]"
                  >
                    View at {item.store.split(" at ").pop()} <Icon name="arrow" size={14} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {mode === "storefront" && (
        <>
          <section className="grid min-h-[calc(100svh-104px)] lg:grid-cols-[54%_46%]">
            <div className="relative flex flex-col justify-between px-4 pb-8 pt-10 md:px-8 lg:px-12 lg:pt-14">
              <div>
                <div className="mb-8 inline-flex border border-black/15 p-1" aria-label="Shop by gender">
                  {(["women", "men"] as Gender[]).map((option) => (
                    <button
                      aria-pressed={gender === option}
                      className={`min-w-24 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] transition ${
                        gender === option
                          ? "bg-[#1d32d5] text-white"
                          : "text-black/55 hover:text-black"
                      }`}
                      key={option}
                      onClick={() => selectGender(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <p className="mb-5 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.2em]">
                  <span className="h-px w-8 bg-black" />{" "}
                  {isWomen ? "Womenswear" : "Menswear"} — The art of volume
                </p>
                <h1 className="font-display max-w-4xl text-[19vw] leading-[0.76] tracking-[-0.06em] sm:text-[14vw] lg:text-[8.8vw]">
                  WEAR
                  <span className="block translate-x-[6%] italic text-[#1d32d5]">the</span>
                  <span className="block">UNSEEN.</span>
                </h1>
              </div>
              <div className="mt-12 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
                <p className="max-w-xs text-sm leading-6 text-black/70">
                  Editorial silhouettes paired with weather-aware daily capsule rotation and
                  resale tools.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={openWardrobe}
                    className="border border-black bg-white/85 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-black hover:text-white"
                  >
                    Wardrobe ({wardrobe.length})
                  </button>
                  <button
                    onClick={() => openAgent("scan")}
                    className="border border-[#1d32d5] bg-[#1d32d5] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#111]"
                  >
                    Upload &amp; Sell
                  </button>
                </div>
              </div>
            </div>

            <div className="relative min-h-[65svh] overflow-hidden bg-[#d6cec1]">
              <img
                className="h-full w-full object-cover object-center transition duration-700 hover:scale-[1.015]"
                src={hero.src}
                alt={hero.alt}
              />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white md:bottom-8 md:left-8 md:right-8">
                <div className="bg-black/50 px-3.5 py-2 backdrop-blur-sm">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/75">
                    Signature piece
                  </p>
                  <p className="mt-0.5 font-display text-2xl sm:text-3xl">{hero.piece}</p>
                </div>
                <button
                  onClick={() =>
                    addToBag({
                      key: `hero-${gender}`,
                      name: hero.piece,
                      price: parseZar(hero.price),
                      image: hero.src,
                    })
                  }
                  className="border border-white/70 bg-black/60 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm transition hover:bg-white hover:text-black"
                >
                  Add to bag · {hero.price}
                </button>
              </div>
            </div>
          </section>

          <section className="border-y border-black/10 bg-white/60 px-4 py-4 md:px-8 lg:px-12">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em]">
                {liveWeather
                  ? `Today ${liveWeather.temperatureC}°C · ${liveWeather.conditionLabel}`
                  : "Checking today's weather…"}
                <span className="ml-3 text-black/50">
                  {wardrobe.length} pieces · {formatZar(cashOutCandidatesValue)} ready to cash out
                </span>
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => {
                    openWardrobe();
                    void syncWeatherAndStyle();
                  }}
                  className="border border-black bg-white/85 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-black hover:text-white"
                >
                  Style today&apos;s look
                </button>
                <button
                  onClick={() => setPanel("saved")}
                  className="border border-black/30 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] transition hover:border-black"
                >
                  Saved ({saved.length})
                </button>
              </div>
            </div>
          </section>

          <section id="new" className="bg-[#111] px-4 py-16 text-white md:px-8 md:py-24 lg:px-12">
            <div className="mb-10 flex items-end justify-between border-b border-white/20 pb-6 md:mb-14">
              <div>
                <p className="mb-3 text-[10px] uppercase tracking-[0.22em] text-white/55">
                  Fresh from the {isWomen ? "women's" : "men's"} edit
                </p>
                <h2 className="font-display text-4xl tracking-[-0.04em] sm:text-6xl">
                  {isWomen ? "New expressions" : "New proportions"}
                </h2>
              </div>
              <button
                onClick={() => openAgent("queue")}
                className="hidden items-center gap-3 text-[10px] font-bold uppercase tracking-[0.18em] sm:flex"
              >
                Queue ({activeResaleListings.length}) <Icon name="arrow" />
              </button>
            </div>

            <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Filter by mood">
              {[null, ...categories.map((c) => c.name)].map((name) => (
                <button
                  aria-pressed={mood === name}
                  className={`border px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] transition ${
                    mood === name
                      ? "border-white bg-white text-black"
                      : "border-white/30 text-white/70 hover:border-white hover:text-white"
                  }`}
                  key={name ?? "all"}
                  onClick={() => chooseMood(name)}
                >
                  {name ?? "All"}
                </button>
              ))}
            </div>

            {visibleProducts.length === 0 && (
              <p className="py-10 text-sm text-white/70">Nothing in this mood yet.</p>
            )}

            <div className="grid gap-8 md:grid-cols-3 md:gap-6">
              {visibleProducts.map((product, index) => (
                <article className={`group ${index === 1 ? "md:pt-14" : ""}`} key={product.id}>
                  <div className="relative aspect-[3/4] overflow-hidden bg-[#ddd7ce]">
                    <img
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                      src={product.image}
                      alt={product.name}
                    />
                    <span className="absolute left-3.5 top-3.5 bg-[#f3f0e9] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-black">
                      0{product.id}
                    </span>
                    <button
                      aria-label={`${
                        saved.includes(product.id) ? "Remove" : "Add"
                      } ${product.name} ${saved.includes(product.id) ? "from" : "to"} favorites`}
                      className="absolute right-3.5 top-3.5 flex size-9 items-center justify-center rounded-full bg-white/90 text-black transition hover:scale-105"
                      onClick={() => toggleSaved(product.id)}
                    >
                      <Icon name="heart" size={16} filled={saved.includes(product.id)} />
                    </button>
                    <button
                      onClick={() =>
                        addToBag({
                          key: `p-${product.id}`,
                          name: product.name,
                          price: parseZar(product.price),
                          image: product.image,
                        })
                      }
                      className="absolute bottom-0 left-0 right-0 translate-y-full [@media(hover:none)]:translate-y-0 bg-[#1d32d5] py-3.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white transition-transform duration-300 group-hover:translate-y-0 focus:translate-y-0"
                    >
                      Add to bag
                    </button>
                  </div>
                  <div className="mt-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-xl">{product.name}</p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-[0.15em] text-white/50">
                        {product.type}
                      </p>
                    </div>
                    <span className="text-sm text-white/85">{product.price}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section id="collection" className="px-4 py-16 md:px-8 md:py-24 lg:px-12">
            <div className="mb-10 grid gap-4 lg:grid-cols-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em]">Shop by mood</p>
              <div>
                <h2 className="font-display text-4xl leading-[0.95] tracking-[-0.04em] sm:text-6xl">
                  Choose your
                  <br />
                  <i className="text-[#1d32d5]">perspective.</i>
                </h2>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {categories.map((category, index) => (
                <button
                  type="button"
                  onClick={() => openCollection(category.name)}
                  className="group relative aspect-[4/5] w-full overflow-hidden bg-[#d8d3cb] text-left"
                  key={category.name}
                >
                  <img
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    src={category.image}
                    alt={category.name}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between p-5 text-white">
                    <div>
                      <span className="text-[9px] uppercase tracking-[0.2em] text-white/65">
                        0{index + 1}
                      </span>
                      <h3 className="mt-1 font-display text-2xl sm:text-3xl">{category.name}</h3>
                    </div>
                    <span className="flex size-10 items-center justify-center rounded-full border border-white/50 transition group-hover:bg-white group-hover:text-black">
                      <Icon name="arrow" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section
            id="story"
            className="mx-4 mb-5 grid bg-[#1d32d5] text-white md:mx-8 md:grid-cols-2 lg:mx-12"
          >
            <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/65">
                The Véra &amp; ReThread standard
              </p>
              <blockquote className="my-12 font-display text-3xl leading-[1.06] tracking-[-0.03em] sm:text-4xl lg:text-5xl">
                “Style daily from what you love, restructure what drifts, and cash out what you
                no longer wear.”
              </blockquote>
              <div className="flex flex-wrap gap-4">
                <button
                  onClick={openWardrobe}
                  className="flex w-fit items-center gap-2 border-b border-white/50 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em]"
                >
                  Open Wardrobe <Icon name="arrow" />
                </button>
                <button
                  onClick={() => openAgent("scan")}
                  className="flex w-fit items-center gap-2 border-b border-white/50 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em]"
                >
                  Upload &amp; Sell <Icon name="arrow" />
                </button>
              </div>
            </div>
            <div className="min-h-[380px] bg-[url('https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1200&q=85')] bg-cover bg-center" />
          </section>
        </>
      )}

      <footer className="px-4 pb-10 pt-12 md:px-8 lg:px-12">
        <div className="grid gap-10 border-t border-black/15 pt-10 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p className="font-display text-3xl">VÉRA.</p>
            <p className="mt-3 max-w-sm text-sm leading-6 text-black/60">
              Wardrobe curation, live-weather daily outfit planning, and resale tools in ZAR.
            </p>
            <form className="mt-5 flex max-w-sm" onSubmit={handleSubscribe}>
              <label className="sr-only" htmlFor="newsletter-email">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email for new drops"
                className="min-w-0 flex-1 border border-black/20 bg-white/80 px-3 py-2.5 text-sm outline-none focus:border-black"
              />
              <button
                type="submit"
                className="shrink-0 bg-[#111] px-4 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-[#1d32d5]"
              >
                Join
              </button>
            </form>
          </div>
          {[
            ["Explore", "Storefront", "Wardrobe", "Resale Queue", "Journal"],
            ["Tools", "Upload & Scan", "Stylist", "Floor Guardrail", "Cash-Out"],
          ].map(([title, ...links]) => (
            <div key={title}>
              <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.18em]">{title}</p>
              <div className="flex flex-col gap-2.5 text-sm text-black/60">
                {links.map((link) => (
                  <button
                    className="w-fit text-left hover:text-black"
                    key={link}
                    onClick={() =>
                      link === "Wardrobe" || link === "Stylist"
                        ? openWardrobe()
                        : link === "Resale Queue" || link === "Floor Guardrail"
                        ? openAgent("queue")
                        : link === "Cash-Out"
                        ? openAgent("earnings")
                        : link === "Upload & Scan"
                        ? openAgent("scan")
                        : link === "Journal"
                        ? goToSection("story")
                        : selectGender(gender)
                    }
                  >
                    {link}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-2 border-t border-black/10 pt-4 text-[10px] uppercase tracking-[0.14em] text-black/50 sm:flex-row sm:justify-between">
          <span>© 2026 Véra × ReThread</span>
          <span>ZAR · Live Weather + Optional Gemini API</span>
        </div>
      </footer>

      {panel && (
        <div
          className="fixed inset-0 z-[60] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={panel === "bag" ? "Shopping bag" : panel === "saved" ? "Saved items" : "Order placed"}
        >
          <button
            aria-label="Close panel"
            className="absolute inset-0 bg-black/50"
            onClick={() => setPanel(null)}
          />
          <aside className="relative flex h-full w-full max-w-md flex-col bg-[#f3f0e9] shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/10 px-5 py-4">
              <h2 className="font-display text-3xl tracking-[-0.03em]">
                {panel === "bag"
                  ? `Bag (${bagCount})`
                  : panel === "saved"
                  ? `Saved (${saved.length})`
                  : "Order placed"}
              </h2>
              <button aria-label="Close panel" onClick={() => setPanel(null)}>
                <Icon name="x" size={24} />
              </button>
            </div>

            {panel === "bag" && (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                  {bag.length === 0 && (
                    <div className="py-10 text-center text-sm text-black/60">
                      <p>Your bag is empty.</p>
                      <button
                        className="mt-4 border border-black px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] transition hover:bg-black hover:text-white"
                        onClick={() => goToSection("new")}
                      >
                        Shop new arrivals
                      </button>
                    </div>
                  )}
                  {bag.map((line) => (
                    <div className="flex gap-3 border-b border-black/10 pb-4" key={line.key}>
                      <img className="h-24 w-20 shrink-0 object-cover" src={line.image} alt={line.name} />
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display text-lg leading-tight">{line.name}</p>
                          <button
                            aria-label={`Remove ${line.name} from bag`}
                            className="text-black/50 hover:text-black"
                            onClick={() => removeFromBag(line.key)}
                          >
                            <Icon name="x" size={16} />
                          </button>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center border border-black/20">
                            <button
                              aria-label={`Decrease quantity of ${line.name}`}
                              className="px-2.5 py-1 text-sm"
                              onClick={() => changeBagQty(line.key, -1)}
                            >
                              −
                            </button>
                            <span className="min-w-6 text-center text-sm">{line.qty}</span>
                            <button
                              aria-label={`Increase quantity of ${line.name}`}
                              className="px-2.5 py-1 text-sm"
                              onClick={() => changeBagQty(line.key, 1)}
                            >
                              +
                            </button>
                          </div>
                          <span className="text-sm font-semibold">{formatZar(line.price * line.qty)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="space-y-3 border-t border-black/10 px-5 py-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="uppercase tracking-[0.14em] text-black/60">Subtotal</span>
                    <span className="font-display text-2xl">{formatZar(bagTotal)}</span>
                  </div>
                  <p className="text-xs text-black/55">
                    Demo checkout: placing an order does not take payment.
                  </p>
                  <button
                    disabled={bag.length === 0}
                    onClick={placeOrder}
                    className="w-full bg-[#1d32d5] py-3 text-[11px] font-bold uppercase tracking-[0.18em] text-white transition hover:bg-[#111] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Place order
                  </button>
                  <button
                    onClick={() => setPanel(null)}
                    className="w-full border border-black/25 py-3 text-[11px] font-bold uppercase tracking-[0.18em] transition hover:border-black"
                  >
                    Continue shopping
                  </button>
                </div>
              </>
            )}

            {panel === "saved" && (
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {savedProducts.length === 0 && (
                  <div className="py-10 text-center text-sm text-black/60">
                    <p>Tap the heart on any piece to save it here.</p>
                    <button
                      className="mt-4 border border-black px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.16em] transition hover:bg-black hover:text-white"
                      onClick={() => goToSection("new")}
                    >
                      Browse new arrivals
                    </button>
                  </div>
                )}
                {savedProducts.map((product) => (
                  <div className="flex gap-3 border-b border-black/10 pb-4" key={product.id}>
                    <img className="h-24 w-20 shrink-0 object-cover" src={product.image} alt={product.name} />
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <p className="font-display text-lg leading-tight">{product.name}</p>
                        <p className="text-xs uppercase tracking-[0.14em] text-black/50">
                          {product.type} · {product.price}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          className="flex-1 bg-[#1d32d5] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white transition hover:bg-[#111]"
                          onClick={() =>
                            addToBag({
                              key: `p-${product.id}`,
                              name: product.name,
                              price: parseZar(product.price),
                              image: product.image,
                            })
                          }
                        >
                          Add to bag
                        </button>
                        <button
                          className="border border-black/25 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] transition hover:border-black"
                          onClick={() => toggleSaved(product.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {panel === "ordered" && lastOrder && (
              <div className="flex flex-1 flex-col items-start justify-center gap-4 px-5">
                <p className="text-sm text-black/70">
                  Thank you. Order <b>{lastOrder.ref}</b> for {lastOrder.count}{" "}
                  {lastOrder.count === 1 ? "item" : "items"} totalling{" "}
                  <b>{formatZar(lastOrder.total)}</b> was recorded in this demo. No payment was taken.
                </p>
                <button
                  onClick={() => setPanel(null)}
                  className="bg-[#1d32d5] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.18em] text-white transition hover:bg-[#111]"
                >
                  Back to storefront
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {notice && (
        <div
          className="fixed bottom-4 right-4 z-[70] flex max-w-sm items-center gap-3 bg-[#111] px-4 py-3 text-xs text-white shadow-xl"
          role="status"
        >
          <span className="size-2 shrink-0 rounded-full bg-[#1d32d5]" />
          <span>{notice}</span>
        </div>
      )}
    </main>
  );
}