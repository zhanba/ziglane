# Ziglane Proxy Switcher

Switch proxies from the Chrome toolbar, route specific sites by rule, and preview routes before applying them.

<p align="center">
  <a href="https://chromewebstore.google.com/detail/fedeogocmohgfcjeaeajmlkfidlbgeie">
    <img src="docs/add-to-chrome.png" width="210" height="48" alt="Add to Chrome">
  </a>
</p>

![Ziglane profiles with Auto Switch selected](docs/overview.png)

## Install or upgrade

### Chrome Web Store (recommended)

1. Open [Ziglane in the Chrome Web Store](https://chromewebstore.google.com/detail/fedeogocmohgfcjeaeajmlkfidlbgeie) in Chrome 125+ and click **Add to Chrome → Add extension**.
2. Open Chrome’s **Extensions** menu and pin **Ziglane** to the toolbar.

<details>
<summary><strong>Build and install from source</strong></summary>

Use npm with Node.js 22.18 or later in the 22.x line, or Node.js 24+.

```sh
git clone https://github.com/zhanba/ziglane.git
cd ziglane
npm ci
npm run build
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the generated `ziglane/dist/` folder containing `manifest.json`.
3. Keep that folder in place. To upgrade, update the source, run `npm ci` and `npm run build` again, then click **Reload** on Ziglane’s extension card.

</details>

## Get started

**Bring your own proxy.** Ziglane supports HTTP, HTTPS, SOCKS4, SOCKS5 and PAC scripts. Profiles stay on your device. Chrome’s proxy settings stay unchanged until you select a profile.

Open **Ziglane → Manage profiles**. Next to **Local proxy**, choose **Edit profile**, enter your server’s protocol, host and port, then save.

- **Use one proxy** — Select **Local proxy** from the toolbar.
- **Route selected sites** — In **Rules → Auto Switch**, add a **Domain and subdomains** rule for `example.com` targeting **Local proxy**. Keep **Direct** as the fallback.
- **Preview a rule** — In **Route tester**, select **Auto Switch**. Verify that `www.example.com` uses **Local proxy** and `example.org` uses **Direct**, then activate **Auto Switch** from the toolbar.

Choose **Restore default** in the toolbar to return control to Chrome.

## Migrate from ZeroOmega or SwitchyOmega

Open **Backups → Choose backup**, select a JSON or `.bak` file, and review warnings before merging. Activate the imported profile when ready. [Check migration limits](docs/compatibility.md).

[Website](https://ziglane.ryannz.com/) · [Support](SUPPORT.md) · [Privacy](PRIVACY.md)
