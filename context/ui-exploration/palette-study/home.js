/* Reuse v1's home and dialogs without redesigning the other four workspaces. */
const studyVersion=document.body.dataset.study;
const studyOther=studyVersion==='v1.3'?'v1.4':'v1.3';
const studyRender=render;
state.language=new URLSearchParams(location.search).get('lang')==='en'?'en':'zh';
state.view='home';
words.zh.footer=`首頁配色比較 / ${studyVersion}`;
words.en.footer=`HOME COLOUR STUDY / ${studyVersion}`;
words.zh.footerNote='僅比較首頁配色 · 示意資料 · 其他工作區待選定後延伸';
words.en.footerNote='Home palette only · sample data · other workspaces follow after selection';

// Explain the scope without sending the user to a partially themed workspace.
function explainStudy(){toast(state.language==='zh'?'本輪先比較首頁配色，其他工作區待選定後延伸。':'This study compares home colours. Other workspaces will follow.');}

// Preserve the full v1 home markup; only version labels and comparison links are added.
render=function renderStudy(){
  state.view='home';studyRender();
  document.title=`FishSniper · ${studyVersion} · ${state.language==='zh'?'首頁配色比較':'Home colour study'}`;
  const target=`../${studyOther}/index.html?lang=${state.language}`;
  const label=`${studyVersion} ⇄ ${studyOther}`;
  const badge=document.querySelector('.prototype');
  badge.outerHTML=`<a class="pill prototype" href="${target}" aria-label="${state.language==='zh'?'切換配色比較':'Switch colour study'}">${label}</a>`;
  document.querySelector('.footer>span:first-child').innerHTML=`<a href="${target}">${label}</a>`;
};

// Keep home interactions such as weather, evidence and catch dialogs; defer other workspaces.
navigate=function navigateStudy(view){if(view==='home'){render();window.scrollTo(0,0);}else explainStudy();};

// Intercept navigation links before v1's handlers while retaining keyboard and browser behaviour.
document.addEventListener('click',function stayOnStudy(event){
  const link=event.target.closest('a[href^="#"]');if(!link)return;
  const target=link.getAttribute('href');if(target==='#main'||target==='#home')return;
  event.preventDefault();explainStudy();
});
render();
