# Firm-hosted intake for Non-Express Entry PNP

The RCIC works in the extracted **ImmiRelay.html** on an approved local device. Only the single client page needs hosting. No ImmiRelay account, database or server key is required.

## Publish the public client page

1. Download the [v0.11.1 kit](https://jainishkumar.github.io/ImmiRelay/Portal-Copilot-v0.11.1.zip) from a trusted source and verify its digest. The public page is **intake-v0.8.2.html**. You can also export it under **Client invitations → Firm website → Download client page**.
2. Serve this file unchanged on a dedicated, controlled HTTPS site such as `https://intake.example.org/intake-v0.8.2.html`. Keep your private workspace, returns, keys and backups out of the site directory and source control.
3. Use a direct final URL ending in .html with no query, fragment or redirects. Set Content-Type to text/html with UTF-8. Keep the embedded Content Security Policy intact. Disable automatic script injection, page optimizers, URL rewriting, translation plugins, analytics, third-party assets, service workers and CMS overlays. Restrict administrative access, monitor deployments and verify the published file digest.
4. Return these response headers in addition to the page policy.

```http
Content-Security-Policy: frame-ancestors 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Cache-Control: no-store
```

5. Open the page without a fragment first. It should say **Invitation unavailable**. In the local workspace, enter the exact final address and choose **Create invitation**. Test your generated link on a separate device with synthetic details, including a wrong firm code, the correct code, a saved draft, its resumption, a checklist PDF and return import. Check for unexpected network requests while filling and downloading.
6. Communicate the expected site and verification code separately over a known channel. Use a direct link. A client who receives a truncated link should ask for a replacement. An invitation file is an alternative if links are unreliable.
7. Review your deployment, access, retention and incident procedures independently before authorizing a real case. Consult [security notes](SECURITY.md) and the [operator guide](ENTRY-CHECK.md).

## Updates and incident response

Keep a verified version available while its invitations and drafts are active. Generate new invitations if the address changes. Record the public page version and approved digest. The firm backup holds decryption keys, so keep the original backup across upgrades. A lost password can be replaced with the backup plus separate recovery code. A reset does not revoke access through old backups.

If key material or an intake host may have been compromised, stop use, notify your privacy lead, follow your incident plan, replace keys and reissue invitations through a verified channel. Removing a hosted page does not disable copies already downloaded. There is no central account, key recovery or link revocation service.
