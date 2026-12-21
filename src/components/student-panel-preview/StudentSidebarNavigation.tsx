"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { navItems, statisticsNavItems } from "./data";
import { Icon } from "./icons";
import styles from "./student-sidebar-navigation.module.css";

const statisticsPaths = statisticsNavItems.flatMap((item) => item.href ? [item.href] : []);
export const STUDENT_ARENA_NAV_VISIBLE = false;

function isStatisticsPath(pathname: string) {
  return statisticsPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isActivePath(pathname: string, href: string) {
  if (href === "/ogrenci") return pathname === href;
  if (href === "/egzersizler") return pathname.startsWith(href) && !pathname.startsWith("/egzersizler/mental-aritmetik");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function StudentSidebarBrand({ placement = "sidebar" }: { placement?: "sidebar" | "header" }) {
  return (
    <Link href="/ogrenci" className={styles.brandLink} data-placement={placement} aria-label="İdil Hızlı Okuma ana sayfası">
      <Image
        src="/assets/idil-hizli-okuma-logo.webp"
        alt="İdil Hızlı Okuma"
        width={2048}
        height={480}
        loading="eager"
        className={styles.brandImage}
      />
    </Link>
  );
}

export function StudentSidebarNavigation({ className, onNavigate, showArena = false }: { className?: string; onNavigate?: () => void; showArena?: boolean }) {
  const pathname = usePathname();
  const statisticsActive = isStatisticsPath(pathname);
  const [manuallyOpen, setManuallyOpen] = useState(false);
  const statisticsOpen = statisticsActive || manuallyOpen;

  return (
    <nav className={`${styles.navigation} ${className ?? ""}`} aria-label="Öğrenci menüsü">
      {navItems.slice(0, 5).map((item, index) => item.href && (
        <Link
          key={item.label}
          href={item.href}
          className={styles.navLink}
          data-tone={["blue", "teal", "purple", "orange", "pink"][index]}
          aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
          onClick={onNavigate}
        >
          <span className={styles.iconTile}><Icon name={item.icon} /></span>
          <span className={styles.label}>{item.label}</span>
        </Link>
      ))}

      {STUDENT_ARENA_NAV_VISIBLE && showArena && (
        <Link
          href="/ogrenci/zihin-arenasi"
          className={styles.navLink}
          data-tone="pink"
          aria-current={isActivePath(pathname, "/ogrenci/zihin-arenasi") ? "page" : undefined}
          onClick={onNavigate}
        >
          <span className={styles.iconTile}><Icon name="target" /></span>
          <span className={styles.label}>Zihin Arenası</span>
        </Link>
      )}

      <section className={styles.statisticsGroup} data-active={statisticsActive || undefined}>
        <button
          type="button"
          className={styles.navLink}
          data-tone="emerald"
          aria-expanded={statisticsOpen}
          aria-controls="student-statistics-links"
          onClick={() => setManuallyOpen((open) => !open)}
        >
          <span className={styles.iconTile}><Icon name="chart" /></span>
          <span className={styles.label}>İstatistiklerim</span>
          <Icon name="arrow" className={styles.disclosureIcon} />
        </button>
        {statisticsOpen && (
          <div id="student-statistics-links" className={styles.submenu}>
            {statisticsNavItems.map((item) => item.href && (
              <Link
                key={item.label}
                href={item.href}
                className={styles.subLink}
                aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
                onClick={onNavigate}
              >
                <span className={styles.subDot} aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </section>

      {navItems.slice(5).map((item) => item.href && (
        <Link
          key={item.label}
          href={item.href}
          className={styles.navLink}
          data-tone="slate"
          aria-current={isActivePath(pathname, item.href) ? "page" : undefined}
          onClick={onNavigate}
        >
          <span className={styles.iconTile}><Icon name={item.icon} /></span>
          <span className={styles.label}>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
