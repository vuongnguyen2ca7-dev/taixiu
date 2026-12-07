# Sân Chơi May Mắn

A lightweight arcade of five mini-games built with plain HTML, CSS, and JavaScript. It runs in the browser, needs no backend or build step, and can be hosted directly with GitHub Pages.

## Features

- **Shared round timer:** 60 seconds to place bets, with betting locked during the final 5 seconds. Results are revealed after a 10-second countdown before the next round.
- **Sic Bo:** Bet Over or Under on the total from three dice.
- **Odd/Even:** Bet on whether zero, two, or four of the four disks are red, or whether one or three are red.
- **Bau Cua:** Pick among six mascots: Gourd, Crab, Shrimp, Fish, Rooster, and Stag.
- **Virtual Match:** Bet on a simulated football match outcome (1X2).
- **Fish Hunter:** Play a real-time HTML5 canvas game with multiple cannon power levels.
- **Virtual coins:** Start with demo coins, refill them in the app, and keep the balance in browser `localStorage`.
- **History and stats:** Recent round results and win/loss and virtual profit/loss totals are saved in `localStorage`.
- **Audio and responsive layout:** Synthesized sound effects with a mute toggle, plus layouts and touch controls suited to smaller screens.

## Demo coins only

This project is for entertainment and demonstration purposes only. It uses fictional virtual coins with **no cash value**. Coins cannot be redeemed or exchanged for money or prizes, and the app does not process real-money bets or payments. The refill button only adds demo coins.

Coins, preferences, and recent history are stored locally in the current browser. They are not shared across devices. Clearing the browser's site data may remove them.

## Project files

```text
.
├── index.html   # Page structure and game interface
├── styles.css   # Visual design, animations, and responsive styles
├── app.js       # Game logic, timer, audio, canvas game, and localStorage
└── README.md    # Project overview and publishing instructions
```

## Run locally

Open `index.html` in a modern browser. No dependencies or build commands are required.

## Publish with GitHub Pages

1. Create a GitHub repository.
2. Add `index.html`, `styles.css`, `app.js`, and `README.md` to the **root** of the repository. Keep the three app files together so their relative paths continue to work.
3. Commit and push the files to the repository's `main` branch (or your chosen publishing branch).
4. On GitHub, open the repository's **Settings** and select **Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select the publishing branch and the `/(root)` folder, then click **Save**.
7. Wait for GitHub Pages to finish deploying. Open the URL shown on the Pages settings screen; it will usually look like `https://<username>.github.io/<repository>/`.

There is no package installation, backend, or build workflow to configure.
