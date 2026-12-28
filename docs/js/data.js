export const APSD = [
  ['無', '未安裝主動防護系統。'],
  ['美國', 'Iron Curtain（Artis）。車頂四周的長條架朝下發射，在來襲彈貼近車身時由上方擊毀。美國陸軍曾用史崔克測試，未量產採用。'],
  ['德國', 'StrikeShield，前身為 AMAP-ADS（萊茵金屬）。感測器與反制模組分散裝在車身四周，各自負責一段近距離範圍。'],
  ['以色列', 'Trophy（Rafael）。四面雷達搭配左右兩具可旋轉發射器，已在梅卡瓦戰車與 Namer 裝甲車上服役，也裝在美軍 M1。'],
  ['歐洲', 'LEDS-150（Saab，瑞典）。雷射警告器加上可旋轉的發射器，發射 Mongoose 攔截彈，在距離車身較遠處攔截。'],
  ['俄國', 'Arena（KBM）。砲塔頂端的多面雷達配合環繞砲塔的彈匣，彈匣彈出後在空中向下引爆。'],
  ['烏克蘭', 'Zaslon-L（Microtek）。每個模組自帶雷達與伸縮式反制管，模組各自獨立運作。'],
];
export const SPEC = [
  ['乘員', '3 人，另載 21 名武裝士兵（部分資料列為 24 或 25 人）'],
  ['戰鬥全重', '約 25.7 公噸（56,552 磅）；RAM/RS 型 29.1 短噸'],
  ['長、寬、高', '8.16 × 3.27 × 3.32 公尺（321.3 × 128.7 × 130.5 英寸）'],
  ['離地高', '41 公分'],
  ['車體', '焊接 5083 鋁合金，厚 25 至 45 公釐，本車另裝 EAAK 附加裝甲'],
  ['引擎', 'Cummins VT400 柴油引擎，400 馬力；RAM/RS 型換裝 VTA-903T，525 馬力'],
  ['變速箱', 'HS-400-3A1，前進四檔、後退兩檔'],
  ['水上推進', '兩具噴水推進器，每分鐘 14,000 加侖，靜推力 3,025 磅'],
  ['油量', '171 加侖（647 公升）'],
  ['航程', '陸上約 480 公里（RAM/RS 型約 320 公里），水上 7 小時'],
  ['懸吊', '每側六組雙輪，扭力管加扭力桿'],
  ['履帶', '寬 53 公分、節距 15 公分，每側 84 至 85 片'],
  ['越野', '爬坡 60%、垂直障礙 0.91 公尺、壕溝 2.4 公尺'],
  ['武器', '12.7 公釐 M2HB 機槍、40 公釐 MK19 榴彈機槍'],
  ['彈藥', 'M2 待發 200 發、車載 1,000 發；MK19 待發 96 發、車載 768 發'],
  ['沿革', 'LVTP7A1 於 1983 年起生產交付，1985 年改稱 AAV7A1；RAM/RS 於 1998 年投產'],
];
import { ZONES } from './garage.js';
export function dataHTML() {
  const bar = (l, v, max, t, u) => `<span>${l}</span><i class="${u ? 'u' : ''}" style="width:${v / max * 100}%">${t}</i>`;
  return `<h2>實車能跑多快，這裡又能跑多快</h2><p style="margin:0;max-width:34em">試駕的極速依指定設為陸上 100 公里、水上 15 節，都高於實車的公開數據。</p>
<h3>陸上極速</h3><div class="bar">${bar('實車', 72, 100, '72 km/h')}${bar('本展示試駕', 100, 100, '100 km/h', 1)}</div>
<h3>水上極速</h3><div class="bar">${bar('實車', 7.1, 15, '7.1 節')}${bar('本展示試駕', 15, 15, '15 節', 1)}</div>
<p class="n">實車水上數據原文為 8.2 mph，約 13.2 km/h。</p>
<h3>主要諸元</h3><table>${SPEC.map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>
<h3>主動防護系統</h3><p class="n" style="margin-top:0">AAV7 沒有服役中的主動防護系統，下列六種都是假想加裝。</p><table>${APSD.slice(1).map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>
<h3>車庫設備</h3><table>${Object.values(ZONES).map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><p class="n">車庫是虛構場景，螢幕上的檢測數值與庫存數量為示意。</p>
<h3>哪些部分是推定</h3><p style="max-width:38em">外觀依參考照片與公開尺寸製作。駕駛艙、砲塔內部與引擎艙找不到足夠的公開照片，儀表、開關和管線的位置是依公開說明推定的重建，標示牌為示意文字。</p>
<h3>資料來源</h3><p><a href="https://www.inetres.com/gp/military/cv/inf/AAV.html">Gary's U.S. Infantry Weapons Reference Guide</a><br><a href="https://man.fas.org/dod-101/sys/land/aavp7a1.htm">Federation of American Scientists</a><br><a href="https://afvdatabase.com/usa/lvtp7.html">American Fighting Vehicle Database</a><br><a href="https://en.wikipedia.org/wiki/Active_protection_system">Wikipedia，Active protection system</a><br><a href="https://below-the-turret-ring.blogspot.com/2017/01/hardkill-aps-overview.html">Below The Turret Ring，Hardkill APS overview</a></p>`;
}
