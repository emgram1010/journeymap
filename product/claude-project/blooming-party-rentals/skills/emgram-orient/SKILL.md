---
name: emgram-orient
description: Start of every Blooming Party Rentals session. Finds the Blooming architecture in Emgram, reads the owner's "How I work" skills, and lists what maps already exist, before any other work.
---

# Emgram orient — start of every session

## Steps

1. **Find the architecture.** Call `list_maps` and look for the Blooming Party Rentals architecture
   (its `journey_architecture_id`). If several look possible, show them and ask the owner which one
   is right. **Never call `create_workspace` for Blooming**, because it already exists.
2. **Read how the owner works.** Call `get_how_i_work` once. Keep its numbered skills, exceptions
   and lessons in mind for the whole session. When you follow one, say "Following skill #N".
3. **See what exists.** Call `list_scenarios` with the architecture id. Group the maps for yourself:
   - insight maps (strategy, research)
   - runnable maps (processes and routines)
   - drafts and published maps
4. **Say where things stand**, in at most 4 bullets: number of maps, what is in draft, what looks
   unfinished, and the one thing you suggest doing next.

## If something fails

- **Connector not available:** tell the owner that Emgram is not connected in this project, and
  work from the conversation only. Say clearly that nothing will be saved to Emgram.
- **Tool refused (auth or permission):** pass the message on plainly. Do not retry the same call.

## Remember for the session

- The architecture id.
- The ids of the maps you will touch.
- Which "How I work" skills apply.
