import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api/client";
import AuthPage from "./components/AuthPage";
import Dashboard from "./components/Dashboard";
import LandingPage from "./components/LandingPage";
import MigrationDetail from "./components/MigrationDetail";
import MigrationDirectoryPage from "./components/MigrationDirectoryPage";
import MigrationGuidePage from "./components/MigrationGuidePage";
import ModuleMigrationPage from "./components/ModuleMigrationPage";
import Navbar from "./components/Navbar";
import TopicGuidePage from "./components/TopicGuidePage";
import WorkersPanel from "./components/WorkersPanel";
import { findSeoPageByPath, findTopicPageByPath } from "./data/seoPages";
import type { User } from "./types";
import { SITE_URL, applyDynamicSeo } from "./utils/seoHead";

const DEFAULT_TITLE = "Odoo Community Database Migration (v9–v20) | Hedonist";
const DEFAULT_DESC =
  "Online Odoo migration & community database migration (v9–v20). Free neutralized Test DB, ₹8,000/$100 Production upgrade, filestore & restore-ready ZIP.";
const DEFAULT_KEYWORDS =
  "migration odoo, odoo migration, community database migration, Odoo Community database migration, Odoo Community migration tool, Odoo database upgrade service, Odoo 9 to 20, Odoo 10 to 20, Odoo 11 to 20, Odoo 10 to 19, Odoo 11 to 19, Odoo 15 to 20, Odoo 17 to 19, Odoo 18 to 20, Odoo 18 to 19, Odoo 19 to 20, OpenUpgrade alternative, Odoo CE upgrade";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [pathname, setPathname] = useState(window.location.pathname);
  const [publicView, setPublicView] = useState<"landing" | "login" | "register">("landing");
  const [tab, setTab] = useState<"dashboard" | "detail" | "workers">("dashboard");
  const [activeMigrationId, setActiveMigrationId] = useState<string | null>(null);

  const navigatePath = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setPathname(nextPath);
    setPublicView("landing");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const clean = pathname.replace(/\/+$/, "") || "/";
    if (user) {
      applyDynamicSeo({
        title: DEFAULT_TITLE,
        description: DEFAULT_DESC,
        keywords: DEFAULT_KEYWORDS,
        canonicalPath: "/",
      });
      return;
    }

    if (clean === "/migrations") {
      applyDynamicSeo({
        title: "All Odoo Migration Paths (v9 to v20) | Hedonist Solutions",
        description:
          "Browse all 66 Odoo Community Edition upgrade paths from v9 to v20, including 9→20, 10→20, 11→20, 10→19, and any version to Odoo 18, 19, or 20 with hop guides.",
        keywords:
          "Odoo migration paths, Odoo version upgrade matrix, Odoo 9 to 20, Odoo 10 to 20, Odoo 11 to 20, Odoo Community upgrade directory",
        canonicalPath: "/migrations",
        jsonLd: [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Migrations", item: `${SITE_URL}/migrations` },
            ],
          },
          {
            "@type": "CollectionPage",
            name: "Odoo Community Migration Directory (v9 to v20)",
            url: `${SITE_URL}/migrations`,
            description: "Complete matrix of 66 sequential Odoo Community Edition database upgrade paths.",
          },
        ],
      });
      return;
    }

    if (clean === "/module-migration") {
      applyDynamicSeo({
        title: "Odoo Module Migration (v9 to v20) | Hedonist Solutions",
        description:
          "Port custom and third-party Odoo modules cleanly from Odoo 9 to 20. Python ORM refactoring, XML view updates, access rules, and staging UAT validation.",
        keywords:
          "Odoo module migration, port custom Odoo addons, upgrade Odoo custom modules, Odoo XML view migration, Odoo OWL upgrade",
        canonicalPath: "/module-migration",
        ogType: "article",
        jsonLd: [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Module Migration", item: `${SITE_URL}/module-migration` },
            ],
          },
          {
            "@type": "Service",
            name: "Custom & Third-Party Odoo Module Migration (v9 to v20)",
            serviceType: "Software Migration Service",
            url: `${SITE_URL}/module-migration`,
            provider: { "@id": "https://hedonistsolutions.in/#organization" },
          },
        ],
      });
      return;
    }

    const topic = findTopicPageByPath(clean);
    if (topic) {
      applyDynamicSeo({
        title: topic.title,
        description: topic.metaDescription,
        keywords: topic.keywords,
        canonicalPath: topic.path,
        ogType: "article",
        jsonLd: [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Migrations", item: `${SITE_URL}/migrations` },
              { "@type": "ListItem", position: 3, name: topic.headline, item: `${SITE_URL}${topic.path}` },
            ],
          },
          {
            "@type": "TechArticle",
            headline: topic.headline,
            description: topic.metaDescription,
            url: `${SITE_URL}${topic.path}`,
            author: { "@id": "https://hedonistsolutions.in/#organization" },
            publisher: { "@id": "https://hedonistsolutions.in/#organization" },
          },
          ...(topic.faqs.length > 0
            ? [
                {
                  "@type": "FAQPage",
                  mainEntity: topic.faqs.map((f) => ({
                    "@type": "Question",
                    name: f.q,
                    acceptedAnswer: { "@type": "Answer", text: f.a },
                  })),
                },
              ]
            : []),
        ],
      });
      return;
    }

    const guide = findSeoPageByPath(clean);
    if (guide) {
      applyDynamicSeo({
        title: guide.title,
        description: guide.metaDescription,
        keywords: guide.keywords,
        canonicalPath: guide.path,
        ogType: "article",
        jsonLd: [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Migrations", item: `${SITE_URL}/migrations` },
              {
                "@type": "ListItem",
                position: 3,
                name: `Odoo ${guide.sourceMajor} to ${guide.targetMajor}`,
                item: `${SITE_URL}${guide.path}`,
              },
            ],
          },
          {
            "@type": "HowTo",
            name: guide.headline,
            description: guide.metaDescription,
            step: guide.hops.map((hop, idx) => ({
              "@type": "HowToStep",
              position: idx + 1,
              name: `Upgrade Odoo ${hop}`,
              text: `Execute sequential database schema and module migration step ${hop} with pre-startup SQL checks and filestore carry-over.`,
            })),
          },
          {
            "@type": "Service",
            name: `Odoo ${guide.sourceMajor} to ${guide.targetMajor} Community Database Migration`,
            serviceType: "Odoo Migration & Database Upgrade",
            url: `${SITE_URL}${guide.path}`,
            provider: { "@id": "https://hedonistsolutions.in/#organization" },
            areaServed: "Worldwide",
            offers: [
              { "@type": "Offer", name: "Free Test / Neutralized DB", price: "0", priceCurrency: "USD" },
              { "@type": "Offer", name: "Production Upgrade (India)", price: "8000", priceCurrency: "INR" },
              { "@type": "Offer", name: "Production Upgrade (International)", price: "100", priceCurrency: "USD" },
            ],
          },
          {
            "@type": "FAQPage",
            mainEntity: guide.faqs.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          },
        ],
      });
      return;
    }

    applyDynamicSeo({
      title: DEFAULT_TITLE,
      description: DEFAULT_DESC,
      keywords: DEFAULT_KEYWORDS,
      canonicalPath: "/",
    });
  }, [pathname, user]);

  const refreshUser = async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    }
  };

  useEffect(() => {
    if (!getToken()) {
      setBooting(false);
      return;
    }
    void refreshUser().finally(() => setBooting(false));
  }, []);

  if (booting) return null;

  if (!user) {
    if (publicView === "login" || publicView === "register") {
      return (
        <AuthPage
          initialMode={publicView}
          onBack={() => setPublicView("landing")}
          onAuthenticated={(u) => {
            setUser(u);
            setTab("dashboard");
            navigatePath("/");
          }}
        />
      );
    }

    const clean = pathname.replace(/\/+$/, "") || "/";
    if (clean === "/migrations") {
      return (
        <MigrationDirectoryPage
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
          onOpenPath={navigatePath}
        />
      );
    }

    if (clean === "/module-migration") {
      return (
        <ModuleMigrationPage
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
          onOpenPath={navigatePath}
        />
      );
    }

    const topicPage = findTopicPageByPath(clean);
    if (topicPage) {
      return (
        <TopicGuidePage
          page={topicPage}
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
          onOpenPath={navigatePath}
        />
      );
    }

    const seoPage = findSeoPageByPath(clean);
    if (seoPage) {
      return (
        <MigrationGuidePage
          page={seoPage}
          onHome={() => navigatePath("/")}
          onLogin={() => setPublicView("login")}
          onSignup={() => setPublicView("register")}
          onOpenPath={navigatePath}
        />
      );
    }

    return (
      <LandingPage
        onLogin={() => setPublicView("login")}
        onSignup={() => setPublicView("register")}
        onOpenPath={navigatePath}
      />
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        user={user}
        activeTab={tab}
        onNavigate={() => {
          setTab("dashboard");
          setActiveMigrationId(null);
        }}
        onOpenWorkers={() => {
          setTab("workers");
          setActiveMigrationId(null);
        }}
        onLogout={() => {
          setToken(null);
          setUser(null);
          setPublicView("landing");
          navigatePath("/");
        }}
      />

      <main className="main-content">
        {tab === "dashboard" && (
          <Dashboard
            user={user}
            onOpenMigration={(id) => {
              setActiveMigrationId(id);
              setTab("detail");
            }}
            onOpenWorkers={() => setTab("workers")}
            onRefreshUser={() => void refreshUser()}
          />
        )}

        {tab === "workers" && <WorkersPanel />}

        {tab === "detail" && activeMigrationId && (
          <MigrationDetail
            migrationId={activeMigrationId}
            onBack={() => setTab("dashboard")}
            onCompleted={() => void refreshUser()}
          />
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span>© {new Date().getFullYear()} Hedonist Solutions Pvt. Ltd. · Odoo Community Upgrader</span>
          <span>
            Surat, Gujarat, India · <a href="mailto:hello@hedonistsolutions.in">hello@hedonistsolutions.in</a> ·{" "}
            <a href="https://hedonistsolutions.in" target="_blank" rel="noopener noreferrer">
              hedonistsolutions.in
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
