import { Link } from 'wouter';
import { Compass } from 'lucide-react';
import { btnPrimary } from '@/components/shell';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center rise">
      <Compass className="h-10 w-10 text-accent mx-auto" aria-hidden />
      <h1 className="font-display text-5xl text-primary mt-4">This road leads nowhere</h1>
      <p className="text-muted-foreground mt-3">The page you were looking for does not exist. The meals are this way.</p>
      <Link href="/meals" className={`${btnPrimary} mt-8`} data-testid="link-404-meals">Find a meal</Link>
    </div>
  );
}
