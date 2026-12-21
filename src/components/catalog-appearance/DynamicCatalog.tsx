"use client";
import { Art, Brand, CategoryLinks, GameCovers, JumpButton, MobileStudentNavigation, StudentLinks, categoryArt, categoryStyle, type CatalogViewProps } from "./shared";
import styles from "./views.module.css";
export default function DynamicCatalog(props: CatalogViewProps) {
  const { groups, activeGroup, onSelect, selector } = props;
  return <div className={styles.surface} data-view="dynamic"><div className="game-shell">
    <aside className="game-sidebar"><Brand /><div className="side-section">ÖĞRENME ALANIN</div><a className="side-home" href="/ogrenci">⌂ &nbsp; Öğrenci panelim</a><div className="side-section">KATEGORİLER</div><CategoryLinks {...props} /><StudentLinks showArena={props.showArena} /></aside>
    <main className="game-main"><header className="game-top"><span className="section-kicker">KEŞFET / EGZERSİZLER</span><MobileStudentNavigation showArena={props.showArena} />{selector}</header>
      <section className="game-hero"><div className="hero-text"><span className="pill">ÖĞRENMENİN OYUN HALİ</span><h1>Bugün hangi dünyayı<br />keşfetmek istersin?</h1><p>{props.studentName ? `Merhaba ${props.studentName}. ` : ""}Merakını takip et. Zihninin yeni kapılarını aç.</p><JumpButton>Egzersizleri keşfet <span>→</span></JumpButton></div><Art src={categoryArt("island", "word-games")} className="hero-island" alt="Üç boyutlu öğrenme kasabası" eager /><Art src={categoryArt("object", "brain-exercises")} className="hero-small" /><div className="hero-orbit" /></section>
      <div className="section-heading"><h2>Keşfedecek çok şey var.</h2><span>{groups.length} kategori · {groups.reduce((n,g) => n+g.exercises.length,0)} çalışma</span></div>
      <section className="game-categories" aria-label="Kategoriler">{groups.map(g => <button type="button" key={g.id} className={`vivid-category ${activeGroup.id === g.id ? "selected" : ""}`} aria-pressed={activeGroup.id === g.id} onClick={() => onSelect(g.id)} style={categoryStyle(g.id)}><div><h3>{g.title}</h3><p>{g.description}</p><span>{g.exercises.length} çalışma</span></div><Art src={categoryArt("object",g.id)} /><b aria-hidden="true">▶</b></button>)}</section>
      <section className="game-library" id="catalog-tasks" aria-label={`${activeGroup.title} egzersizleri`}><div className="library-heading"><div><span className="section-kicker">OYUN KÜTÜPHANEN</span><h2>{activeGroup.title}</h2><p>{activeGroup.description}</p></div><span className="count-badge">{activeGroup.exercises.length} çalışma</span></div><div className="game-shelf"><GameCovers group={activeGroup} style="store-game" /></div></section>
    </main></div></div>;
}
