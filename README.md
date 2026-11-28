# Keel

Keel is a local staffing desk for one company. A recruiter reviews a parsed profile, confirms the save, and Keel either stores the person or blocks a duplicate before it spends that recruiter's credit.

Phases 1 through 3 of [plan.md](plan.md) are in this repo. It is an original demo. It does not log into Dice, Monster, LinkedIn, Naukri, JobDiva, or Bullhorn.

## Run it

```bash
npm install
npm test
npm run dev
```

Open [http://127.0.0.1:4187](http://127.0.0.1:4187) on this machine, or `http://<your-ip>:4187` (e.g. `http://192.168.1.10:4187`) from any other laptop on the same Wi-Fi.

Two people share Northwind:

- Admin: `rina@northwind.example` / `keel-demo`
- Recruiter: `dev@northwind.example` / `keel-demo`

MongoDB is configured through `MONGODB_URI` in `.env.local`. The app uses the `keel` database on the configured cluster and seeds Northwind on first use. Rina starts with 40 credits. Dev starts with 3, and the desk alerts at 3. Priya Nair is already on the shared list.

## Use the desk

1. Sign in.
2. Open Settings and copy your own extension token. Saves spend your credits, not your teammate's.
3. Open the sample board or Harbor. Review the card, add a note, and save.
4. A new person costs 1 credit. A duplicate costs 0 and still syncs the note.
5. Download the shared list as CSV from Candidates.
6. As Rina, deliver that list from Settings. The local inbox checks the HMAC signature. Dev can see the result but cannot send it.

Team shows both balances. Only an admin can change them.

## Eva

Open Eva and try the Austin Java role. Priya Nair should rank first. People missing Java, or based in another city when the job is Austin, are filtered out. Eva does not send email. Set `EVA_API_KEY` only if you want one extra sentence on the top match. Without it, the explanation stays on this machine.

## Load the extension

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose Load unpacked and select the `extension` folder.
4. Open the extension popup, set the API base to `http://127.0.0.1:4187`, and paste the token from Settings.
5. Open a profile such as [Marcus Hale](http://127.0.0.1:4187/board/marcus-hale) and click Save to desk.

An unknown token returns `invalid_token`. The extension shows that message instead of saving.

## Test on LinkedIn

Open a public LinkedIn profile URL matching `https://www.linkedin.com/in/<profile>/` or a LinkedIn Recruiter Talent Hub URL matching `/talent/hire/<project>/discover/recruiterSearch/profile/<id>`. The extension reads the visible name, headline/title, location, and skills, then shows the normal editable review panel. No LinkedIn login, contact reveal, or private profile access is performed. LinkedIn may change its page markup, so verify the extracted fields before saving.

## Update the extension

The popup checks GitHub releases every six hours and shows when a newer version is available.

- Package a release: `npm run package:extension`
- Update an unpacked installation: `npm run update:extension`
- Publish through GitHub Actions: push a tag such as `v0.5.0`

GitHub Actions packages `dist/keel-assist-<version>.zip` and attaches it to the GitHub release. For fully silent updates, publish the extension through the Chrome Web Store instead of using Developer mode.

## Checks

```bash
npm test
npm run lint
```
