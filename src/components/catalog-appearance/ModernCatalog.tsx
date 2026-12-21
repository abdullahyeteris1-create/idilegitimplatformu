"use client";
import { Art, Brand, GameCovers, JumpButton, MobileStudentNavigation, categoryArt, categoryStyle, type CatalogViewProps } from "./shared";
import { StudentSidebarBrand, StudentSidebarNavigation } from "@/components/student-panel-preview/StudentSidebarNavigation";
import styles from "./views.module.css";
export default function ModernCatalog(props: CatalogViewProps) {
  const {groups, activeGroup, onSelect, selector} = props;
  return <div className={styles.surface} data-view="modern"><div className="studio-shell"><header className="studio-top"><Brand /><span className="studio-top-note">Merakla başla. Kendin için keşfet.</span><MobileStudentNavigation showArena={props.showArena} />{selector}</header><div className="studio-body">
    <aside className="studio-sidebar"><StudentSidebarBrand /><StudentSidebarNavigation className="catalog-student-navigation" showArena={props.showArena} /><div className="studio-side-note"><p>Biraz merak.<br />Biraz odak.<br /><strong>Yepyeni olasılıklar.</strong></p></div></aside>
    <main className="studio-main"><section className="studio-welcome"><Art src={categoryArt("object","brain-exercises")} eager /><div><span className="section-kicker">ZİHNİNE İYİ GELEN BİR ALAN</span><h1>Kendine bir keşif molası ver.</h1><p>Becerilerini geliştirmenin en keyifli yolunu bul.</p></div><JumpButton>Başlayalım <span>↗</span></JumpButton></section>
      <div className="studio-title"><div><span className="section-kicker">MERAKIN SANA YOL GÖSTERSİN</span><h2>Bugün neye odaklanalım?</h2></div><span>{groups.length} öğrenme alanı</span></div>
      <section className="organic-garden" aria-label="Kategoriler">{groups.map((g,i) => <button type="button" key={g.id} className={`organic-area organic-${i%3} ${activeGroup.id === g.id ? "selected" : ""}`} style={categoryStyle(g.id)} onClick={() => onSelect(g.id)} aria-pressed={activeGroup.id === g.id}><div className="medallion"><Art src={categoryArt("object",g.id)} /></div><div className="organic-copy"><span className="section-kicker">{String(i+1).padStart(2,"0")} / KEŞİF ALANI</span><h3>{g.title}</h3><span className="studio-chip">{g.exercises.length} egzersiz <span aria-hidden="true">↗</span></span></div></button>)}</section>
      <section className="studio-collection" id="catalog-tasks" aria-label={`${activeGroup.title} egzersizleri`}><div className="studio-collection-title"><div><span className="section-kicker">SANA AÇILAN OLASILIKLAR</span><h2>{activeGroup.title}</h2></div><span>{activeGroup.exercises.length} farklı keşif</span></div><div className="studio-games"><GameCovers group={activeGroup} style="studio-game" /></div></section>
    </main></div></div></div>;
}
