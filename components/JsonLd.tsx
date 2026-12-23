// components/JsonLd.tsx
import Head from 'next/head';

interface JsonLdProps {
  schemas: object[];
}

const JsonLd = ({ schemas }: JsonLdProps) => (
  <Head>
    {schemas.map((schema, i) => (
      <script
        key={i}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
    ))}
  </Head>
);

export default JsonLd;
