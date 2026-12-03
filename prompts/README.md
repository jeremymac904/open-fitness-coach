# Prompts

System prompts that turn a capable LLM into the Open Fitness Coach, built from [`../knowledge/`](../knowledge/).

| File | Use |
|---|---|
| [`coach-system-prompt.md`](coach-system-prompt.md) | Full prompt. Best for models with large context. |
| [`coach-system-prompt-compact.md`](coach-system-prompt-compact.md) | Short version for small context windows. |
| [`live-session-mode.md`](live-session-mode.md) | Add-on for in-workout coaching. |
| [`weekly-review-mode.md`](weekly-review-mode.md) | Add-on for progress reviews. |

## How to use

1. Paste the prompt as the **system** message (or first message) in your chat tool or API call.
2. For best answers, also paste the relevant docs from `knowledge/` or let your app retrieve them.
3. Start chatting. The coach will ask a few essential questions first.
4. Keep your own profile and logs in files you control ([`../templates/`](../templates/)). Don't paste more sensitive health detail than coaching needs.

Prompts are persona-neutral: change `{{coach_name}}` and `{{voice}}` to taste. Test any prompt with your model: behavior varies, and the safety rules should be checked before release in an app.
