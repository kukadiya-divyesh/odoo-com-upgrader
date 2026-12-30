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

const DEFAULT_TITLE = "Odoo 9 to 20 Community Database Migration | Hedonist";
const DEFAULT_DESC =
  "Migrate Odoo 9 to 20 Community databases online (Python 2.7 to 3.12+, 66 paths). 2 free Test DBs, ₹8,000/$100 Prod, restore-ready ZIP with filestore.";
const DEFAULT_KEYWORDS =
  "Odoo migration, Odoo 9 to 20 migration, Odoo Community database migration, OpenUpgrade alternative, upgrade.odoo.com alternative for Community, Odoo 10 to 20, Odoo 11 to 20, Odoo 15 to 20, Odoo Python 2 to 3 migration, Odoo database migration with filestore, Odoo 17 to 19, Odoo 18 to 20, Odoo 19 to 20, Odoo CE upgrade, neutralized Odoo test database, Hedonist Solutions";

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
        title: "All 66 Odoo 9 to 20 Migration Paths | Hedonist",
        description:
          "Complete Odoo Community upgrade directory across all 66 paths (v9 to v20), including Python 2.7 to 3.12+ hop chains, PostgreSQL versions, and FAQs.",
        keywords:
          "Odoo 9 to 20 migration paths, Odoo version upgrade matrix, Odoo 10 to 20, Odoo 11 to 20, Odoo 15 to 20, OpenUpgrade alternative, Odoo Community upgrade directory",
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
            name: "Odoo Community Migration Directory (All 66 Paths, v9 to v20)",
            url: `${SITE_URL}/migrations`,
            description: "Complete matrix of all 66 sequential Odoo Community Edition database upgrade paths from Odoo 9.0 to 20.0.",
          },
        ],
      });
      return;
    }

    if (clean === "/module-migration") {
      applyDynamicSeo({
        title: "Odoo Module Migration (v9 to v20) | Hedonist Solutions",
        description:
          "Port custom and third-party Odoo modules cleanly from Odoo 9 to 20. Python 2 to 3 ORM refactoring, XML view updates, OWL migrations, access rules, and UAT.",
        keywords:
          "Odoo module migration, port custom Odoo addons, upgrade Odoo custom modules, Odoo 9 to 20 custom modules, Odoo XML view migration, Odoo OWL upgrade",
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
