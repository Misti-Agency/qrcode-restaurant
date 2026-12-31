export function StructuredData() {
  const baseUrl = "https://mistiqrcafe.vercel.app";

  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${baseUrl}/#organization`,
        name: "Misti Agency",
        url: baseUrl,
        logo: `${baseUrl}/logo.png`,
        email: "agencymisti@gmail.com",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Surat",
          addressRegion: "Gujarat",
          addressCountry: "IN",
        },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${baseUrl}/#software`,
        name: "Misti QR Cafe",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web, Android, iOS",
        url: baseUrl,
        image: `${baseUrl}/logo.png`,
        description:
          "Zero-commission QR code menu, live kitchen KDS, waiter & cashier POS, and direct-to-bank restaurant billing SaaS with 52+ language menu translation and OTP/GPS prank-order protection.",
        publisher: {
          "@id": `${baseUrl}/#organization`,
        },
        offers: [
          {
            "@type": "Offer",
            name: "Starter Plan",
            price: "699",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: `${baseUrl}/#pricing`,
          },
          {
            "@type": "Offer",
            name: "Growth Plan",
            price: "1499",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: `${baseUrl}/#pricing`,
          },
          {
            "@type": "Offer",
            name: "Pro Plan",
            price: "2499",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: `${baseUrl}/#pricing`,
          },
        ],
        featureList: [
          "0% commission on restaurant food orders",
          "Table QR code digital menu in 52+ languages",
          "Live Kitchen Display System (KDS) and KOT",
          "OTP and GPS anti-prank order security",
          "Direct Razorpay, Stripe, UPI and cash settlement to restaurant bank",
          "Multi-branch Enterprise restaurant management",
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${baseUrl}/#faq`,
        mainEntity: [
          {
            "@type": "Question",
            name: "Does Misti QR Cafe charge any commission on restaurant food orders?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "No. Misti QR Cafe charges 0% commission on restaurant food orders. Customer payments settle 100% directly into the restaurant's own bank account through their connected Razorpay, Stripe, UPI, or cash counter.",
            },
          },
          {
            "@type": "Question",
            name: "How much does Misti QR Cafe cost in India?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Misti QR Cafe starts at ₹699/month for the Starter Plan (up to 15 tables), ₹1,499/month for the Growth Plan (unlimited tables, KDS, GST billing & staff roles), ₹2,499/month for the Pro Plan (CRM & advanced analytics), and Custom pricing for multi-branch Enterprise chains, with a 14-day free trial.",
            },
          },
          {
            "@type": "Question",
            name: "Can a restaurant prevent fake or prank QR code orders?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. Misti QR Cafe includes built-in GPS location verification and OTP checks so only genuine diners seated inside the restaurant can place table orders.",
            },
          },
          {
            "@type": "Question",
            name: "Does Misti QR Cafe support multiple restaurant branches and multiple languages?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes. Menus can be translated into 52+ languages instantly, and the Enterprise Plan supports multiple restaurant branches with centralized management.",
            },
          },
        ],
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}
