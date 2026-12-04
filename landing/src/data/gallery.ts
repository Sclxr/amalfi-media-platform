import hero from "../assets/hero-2400.webp";
import g1 from "../assets/g1.webp";
import g2 from "../assets/g2.webp";
import g3 from "../assets/g3.webp";
import photo from "../assets/svc-photo.webp";
import drone from "../assets/svc-drone.webp";
import video from "../assets/svc-video.webp";
import exteriorFront from "../assets/exterior-front.jpg";
import aerialLake from "../assets/aerial-lake.jpg";
import kitchenIsland from "../assets/kitchen-island.jpg";
import kitchenWhite from "../assets/kitchen-white.jpg";
import kitchenCherry from "../assets/kitchen-cherry.jpg";
import primaryBath from "../assets/primary-bath.jpg";
import type { ImageMetadata } from "astro";

export type Shot = {
  src: ImageMetadata;
  alt: string;
  tags: string[];
  caption: string;
};

export const shots: Shot[] = [
  { src: hero, alt: "A house at dusk with warm light in the windows and a landscaped front walk", tags: ["photo", "twilight"], caption: "Twilight exterior" },
  { src: g1, alt: "Living room with a fireplace, white sofas, and dark wood floors", tags: ["photo"], caption: "Living room" },
  { src: g3, alt: "Living room opening through sliding doors to a screened pool", tags: ["photo"], caption: "Indoor-outdoor living" },
  { src: photo, alt: "Bright kitchen with white cabinets and a large island", tags: ["photo"], caption: "Kitchen" },
  { src: drone, alt: "Aerial view of homes beside water and trees", tags: ["drone"], caption: "Aerial neighborhood" },
  { src: g2, alt: "Overhead aerial of rooftops beside a lake", tags: ["drone"], caption: "Overhead aerial" },
  { src: video, alt: "A camera on a stabilizer, ready for a walkthrough", tags: ["video"], caption: "Walkthrough setup" },
];

/** Property stills for /portfolio. The walkthrough-setup camera is not included. */
export const portfolioShots: Shot[] = [
  { src: exteriorFront, alt: "Front of a tan stucco home with a tile roof, green double doors, palms and a curved driveway", tags: ["photo"], caption: "Front exterior" },
  { src: kitchenIsland, alt: "White cabinets, a dark espresso island with four cream barstools, a wine fridge and wood-look tile floors", tags: ["photo"], caption: "Kitchen island" },
  { src: aerialLake, alt: "Drone aerial of a home with a screened pool on a large lot beside a lake and golf-course-style lawn", tags: ["drone"], caption: "Lake aerial" },
  { src: kitchenWhite, alt: "White shaker kitchen with black pulls, stainless appliances and a view into an open living area", tags: ["photo"], caption: "White kitchen" },
  shots[0],
  { src: primaryBath, alt: "Double vanity with dark cabinets, a soaking tub and a sliding door to a private courtyard", tags: ["photo"], caption: "Primary bath" },
  shots[2],
  { src: kitchenCherry, alt: "Cherry cabinets, granite counters and a bay-window breakfast nook", tags: ["photo"], caption: "Breakfast nook" },
  shots[5],
  shots[1],
  shots[3],
  shots[4],
];
