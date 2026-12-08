import { serializeJsonLd } from "@/lib/seo/json-ld";

/**
 * Emits sanitized Schema.org JSON-LD inside a native `<script type="application/ld+json">`
 * tag per Next.js structured-data guidance.
 */
export function JsonLd({ data }: { readonly data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(data),
      }}
    />
  );
}
