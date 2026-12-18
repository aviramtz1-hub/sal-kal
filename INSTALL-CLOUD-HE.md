<div dir="rtl">

# סל קל בענן, בלי מחשב בבית ובלי Tailscale

המדריך הזה מעלה את הגרסה שלנו של סל קל לשרת חינמי של Oracle בירושלים. מקבלים כתובת https קבועה (למשל `https://aviram-prices.duckdns.org`) שעובדת מכל טלפון, בבית ובחוץ, כולל סריקת ברקוד במצלמה. לא מתקינים כלום על המחשב או על הטלפונים חוץ מ"הוספה למסך הבית".

**למה Oracle בירושלים:** חלק מהרשתות מגישות את קובצי המחירים רק לכתובות בישראל, ו-Oracle היא היחידה עם שרת חינמי לתמיד באזור ישראלי (2 מעבדים ו-12GB זיכרון, הרבה יותר ממה שצריך). Google, AWS ו-Azure נותנים שרת חינמי רק בארה"ב.

**עלות:** 0 ₪. כרטיס אשראי נדרש בהרשמה ל-Oracle רק לאימות. זיהוי מתמונה (לא חובה) עולה לפי שימוש, כמו בבית.

**מה חסר לעומת מחשב בבית:** סופר-פארם חוסמת שרתים של חברות ענן, אז המחירים שלה לא יופיעו. כל רשתות המזון עובדות.

**השוואה המשותפת:** יש משק בית אחד עם סיסמה אחת. אתה ואשתך נכנסים עם אותה סיסמה ורואים את אותם סלים.

## 1. שלושה דברים להכין (כ-10 דקות)

**א. חשבון Oracle Cloud**
1. נרשמים ב-[oracle.com/cloud/free](https://www.oracle.com/cloud/free/).
2. ב-**Home Region** בוחרים **Israel Central (Jerusalem)**. אי אפשר לשנות את זה אחר כך, והשרת החינמי נוצר רק באזור הזה.

**ב. כתובת חינמית ב-DuckDNS**
1. נכנסים ל-[duckdns.org](https://www.duckdns.org) ומתחברים עם Google.
2. בוחרים שם (למשל `aviram-prices`) ולוחצים **add domain**.
3. מעתיקים את ה-**token** שמופיע למעלה בדף.

**ג. מפתח קריאה ל-GitHub** (כי המאגר פרטי)
1. ב-GitHub: Settings › Developer settings › Personal access tokens › **Fine-grained tokens** › Generate new token.
2. Expiration: **No expiration** (או שנה, ואז מחליפים פעם בשנה).
3. Repository access: **Only select repositories** › `sal-kal`.
4. Permissions › Repository permissions › **Contents: Read-only**. שומרים ומעתיקים את המפתח.

## 2. למלא את הסקריפט

פותחים את הקובץ [`deploy/cloud/oracle-init.sh`](deploy/cloud/oracle-init.sh) (ב-GitHub: כפתור Raw, ואז מעתיקים הכול לפנקס רשימות) וממלאים את השורות שבין `===== fill in =====`:

| שורה | מה כותבים |
|---|---|
| `SAL_PASSWORD` | סיסמת הבית: 12 תווים ומעלה, רק אותיות באנגלית וספרות |
| `GITHUB_TOKEN` | המפתח משלב ג |
| `DUCKDNS_NAME` | השם בלבד, בלי `.duckdns.org` |
| `DUCKDNS_TOKEN` | ה-token משלב ב |
| `ANTHROPIC_API_KEY` | לא חובה: לזיהוי מתמונה וחיפוש חכם (ראו INSTALL-HE.md שלב 5) |

הערכים נכתבים בין המירכאות, למשל `SAL_PASSWORD="Shopping2027Home"`.

## 3. ליצור את השרת

ב-Oracle Cloud: תפריט ☰ › **Compute** › **Instances** › **Create instance**.
1. **Image:** Change image › **Canonical Ubuntu** › 24.04.
2. **Shape:** Change shape › **Ampere** › `VM.Standard.A1.Flex`, עם **2 OCPU** ו-**12 GB**. ליד הצורה צריך להופיע Always Free-eligible.
3. **Networking:** משאירים "Create new virtual cloud network" ו-"Assign a public IPv4 address".
4. **SSH keys:** "Generate a key pair for me" ולוחצים **Save private key**. שומרים את הקובץ, הוא נחוץ רק לתקלות.
5. למטה: **Show advanced options** › **Management** › **Paste cloud-init script**, ומדביקים את כל הסקריפט מהשלב הקודם.
6. **Create**.

אם מופיע "Out of capacity": מנסים שוב מאוחר יותר. בירושלים לפעמים נגמרים השרתים החינמיים לזמן מה.

## 4. לפתוח את השרת לאינטרנט

ההגדרה הזו נעשית פעם אחת, אחרת הכתובת לא נפתחת.
1. בדף השרת: **Primary VNIC** › לוחצים על ה-**Subnet** › לשונית **Security** › **Default Security List**.
2. **Add Ingress Rules:** Source CIDR `0.0.0.0/0`, IP Protocol **TCP**, Destination Port Range `80,443`. שומרים.

## 5. הכניסה הראשונה

1. מחכים כרבע שעה אחרי שהשרת עולה (הוא מתקין הכול לבד).
2. פותחים בטלפון או במחשב `https://<השם-שלך>.duckdns.org`, מקלידים את סיסמת הבית ונכנסים.
3. דף ההגדרות נפתח. לוחצים התחלה ובוחרים את כתובת הבית בכפר סבא. ההורדה הראשונה של המחירים לוקחת בערך חצי שעה, ואחר כך הם מתעדכנים לבד כל 6 שעות.
4. באפליקציה, בכפתור המיקום למעלה, בוחרים **"האזור שלי"**. כפר סבא והוד השרון כבר מסומנות.

## 6. בטלפונים (שלך ושל אשתך)

1. פותחים את הכתובת ומקלידים את סיסמת הבית. הדפדפן זוכר אותה לשנה.
2. **iPhone:** Safari › כפתור השיתוף › **הוספה למסך הבית**. **Android:** Chrome › ⋮ › **התקנת אפליקציה**.
3. ב-iPhone האפליקציה ממסך הבית שומרת בנפרד מ-Safari, אז מקלידים את הסיסמה פעם אחת נוספת בתוכה.

## עדכונים

השרת בודק כל לילה (בסביבות 03:40) אם יש גרסה חדשה בענף `main` ב-GitHub ומתעדכן לבד. הסלים, ההגדרות והמחירים נשמרים. שינוי שעדיין יושב ב-Pull Request (כמו בדיקת המבצע בקופה) יגיע לשרת אחרי שממזגים אותו ל-`main`.

## כדאי לדעת

- **שרת "רדום":** Oracle יכולה לקחת בחזרה שרת חינמי שכמעט לא עובד שבוע שלם. אצלנו הוא מוריד ומעבד מחירים כמה פעמים ביום, אבל אין לזה הבטחה. מה שמבטל את הסיכון הוא שדרוג החשבון ל-**Pay As You Go** (בתפריט Billing › Upgrade). השרת נשאר חינמי כל עוד לא חורגים מהמכסה החינמית. כדאי להגדיר אז Budget עם התראה על 1$.
- **החלפת סיסמה:** מתחברים לשרת (תקלות, למטה), עורכים את `SAL_PASSWORD` בקובץ `/etc/sal-kal/config` ומריצים `sudo bash /srv/sal-kal/src/deploy/cloud/setup.sh`.
- **אם Oracle לא מתאים:** הסקריפט עובד על כל שרת Ubuntu בישראל, למשל שרת קטן ב-Kamatera (בתשלום, בערך 9$ לחודש). מדביקים אותו כ-startup script, או מריצים אותו עם `sudo bash` בשרת.

## תקלות

הכתובת לא נפתחת אחרי 20 דקות? קודם בודקים את שלב 4. אחר כך מתחברים לשרת מה-Mac, עם הקובץ שנשמר בשלב 3 וכתובת ה-IP מדף השרת:
```bash
chmod 600 ~/Downloads/ssh-key-*.key
ssh -i ~/Downloads/ssh-key-*.key ubuntu@<IP>
sudo tail -40 /var/log/sal-kal-setup.log
```
השורה האחרונה צריכה להיות `== ready`. מצב האפליקציה: `systemctl status sal-kal`. היומן שלה: `sudo tail /srv/sal-kal/home/data/sal-kal.log`.

## איך זה בנוי

`deploy/cloud/setup.sh` מתקין את סל קל במצב "מחשב ביתי" (משק בית אחד, מחירים רק לסניפים באזור שלכם) כשירות מערכת שמאזין רק בתוך השרת. לפניו עומד Caddy, שמוציא תעודת https חינמית ומכניס רק דפדפן שהקליד את סיסמת הבית. `deploy/cloud/update.sh` מושך את הגרסה החדשה כל לילה.

</div>
