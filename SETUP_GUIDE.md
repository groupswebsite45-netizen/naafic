# Tilmaamaha Setup-ka Kumbuyuutar Cusub (Complete Setup Guide)

Tilmaamahani waxay si tallaabo-tallaabo ah kuugu sharxayaan sida aad system-ka NAAFIC Hospital ugu wareejin lahayd una kicin lahayd kumbuyuutar kasta oo cusub.

---

## Tallaabada 1-aad: Barnaamijyada Muhiimka ah (Prerequisites)

Kumbuyuutarka cusub ku shub barnaamijyadan:
1. **Node.js (LTS)**: Ka soo degso [nodejs.org](https://nodejs.org/) (Version 18 ama 20+).
2. **VS Code**: Ka soo degso [code.visualstudio.com](https://code.visualstudio.com/).
3. **XAMPP** (MySQL Database): Ka soo degso [apachefriends.org](https://www.apachefriends.org/).
4. **Git**: Ka soo degso [git-scm.com](https://git-scm.com/).

---

## Tallaabada 2-aad: Wareejinta Project-ga

* Ku soo wareeji galalka project-ga Flash Drive (USB) ama ka soo `git clone` garee GitHub.
* Ku fur folder-ka project-ga barnaamijka **VS Code**.

---

## Tallaabada 3-aad: Diyaarinta Database-ka (MySQL / XAMPP)

1. Fur barnaamijka **XAMPP Control Panel**.
2. Guji **Start** qaybaha **Apache** iyo **MySQL**.
3. Tag biraawsarkaaga oo fur: `http://localhost/phpmyadmin`.
4. Guji **New** (Dhinaca bidix), samee database magaciisu yahay:
   * **Database name:** `naaficdb`
   * Collation: `utf8mb4_general_ci`
5. Guji **Create**.

---

## Tallaabada 4-aad: Faylka `.env`

Folder-ka dhexdiisa hubi inuu ku jiro faylka `.env` (haddii uusan jirin samee fayl cusub oo magaciisu yahay `.env`), waxaana ku qor:

```env
DATABASE_URL="mysql://root:@localhost:3306/naaficdb"
JWT_SECRET="09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7"
NODE_ENV="development"
RESEND_API_KEY="YOUR_RESEND_API_KEY"
MAIL_FROM="NAAFIC Hospital <onboarding@resend.dev>"
```

---

## Tallaabada 5-aad: Ku shubista Maktabadaha & Dhisidda Database-ka

Gudaha **VS Code**, fur Terminal-ka (`Ctrl + ~` ama menu-ga sare: *Terminal > New Terminal*), kadibna u kala qor amarradan sida ay u kala horreeyaan:

```bash
# 1. Ku shub dependencies-ka
npm install

# 2. Samee Prisma Client-ka
npx prisma generate

# 3. Toos ugu dhis dhammaan miisaska (Tables) database-ka naaficdb
npx prisma db push
```

*(Fiiro gaar ah: `npx prisma db push` waxay si toos ah oo automatic ah database-kaaga ugu samaynaysaa dhammaan miisaskii looga baahnaa adigoon wax SQL ah gacanta ku gelin).*

---

## Tallaabada 6-aad: Kicinta System-ka

Markay intaas kuu dhamaadaan, qor:

```bash
npm run dev
```

Ama laba jeer ku dhufo faylka **`start.bat`**.

Fur biraawsarkaaga oo booqo:
👉 **`http://localhost:3000`**

System-ku wuxuu ku shaqayn doonaa si xawaare sare leh oo bilaa cilad ah!
