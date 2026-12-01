# Subtle iOS tab translucency — December 1, 2026

Only GlassTabBar opts into the slightly lighter iOS tint. Native regular Liquid Glass remains enabled, with its tint reduced from opaque to 90% alpha. Older iOS blur fallback moves its dark tint from 76% to 70% and light tint from 84% to 78%. Text and icon opacity are unchanged. Android/web and general content surfaces retain their current treatment. Reduce Transparency continues to force the opaque fallback.

Workspace typecheck and mobile suite are the code verification gates. Physical iPhone comparison over scrolling content in both appearances, and with Reduce Transparency enabled, remains pending. Native Liquid Glass rendering also responds to system settings, so these alpha values are tint parameters rather than a promise of total material transparency. No build/deployment or data change performed.
