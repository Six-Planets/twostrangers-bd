import { useEffect } from 'react';

interface PageSeoOptions {
  title: string;
  description: string;
  path?: string;
}

export function usePageSeo({ title, description, path = '/' }: PageSeoOptions) {
  useEffect(() => {
    document.title = title;

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', description);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description);

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      const origin = window.location.origin;
      canonical.setAttribute('href', `${origin}${path}`);
    }
  }, [title, description, path]);
}
