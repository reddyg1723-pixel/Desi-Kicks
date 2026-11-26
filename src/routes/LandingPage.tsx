import { MobileSearch } from '../components/MobileSearch';
import { Hero } from '../components/Hero';
import { GenderSelection } from '../components/GenderSelection';
import { BestSellers } from '../components/BestSellers';
import { WomensCollection } from '../components/WomensCollection';
import { SeoHead } from '../components/SeoHead';

export function LandingPage() {
  return (
    <div>
      <SeoHead
        title="CraftYourSole | Handcrafted Indian Footwear — Juttis, Loafers, Heels & Sneakers"
        description="Shop CraftYourSole for handcrafted Indian footwear — festive juttis & mojaris, leather loafers, women's block heels, daily comfort slip-ons, and athletic runners with pan-India delivery."
        canonicalPath="/"
      />
      <MobileSearch />
      <main className="pb-8 sm:pb-12 md:pb-16">
        <Hero />
        <GenderSelection />
        <BestSellers />
        <section
          aria-label="Women's Footwear Collection"
          className="w-full max-w-[1600px] mx-auto px-2 sm:px-4 md:px-6 py-6 md:py-10"
        >
          <WomensCollection />
        </section>
      </main>
    </div>
  );
}
