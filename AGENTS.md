# AGENTS.md — Aturan Kerja Agen AI (TechCare)

Di awal sesi, **WAJIB baca `HANDOFF.md` dan `AUDIT.md`** terlebih dahulu sebelum melakukan perubahan apa pun.

## Aturan Tetap
1. **Tanpa fitur dummy/palsu:** Semua fitur harus bekerja nyata, atau diberi label jujur `"Simulasi"` / `"Mode demo"`.
2. **Desain monokrom Apple-style:** Pertahankan `#F5F5F7`, `#FFFFFF`, `#1D1D1F`, `#0071E3`, `#D70015`, `AppleSelect`, serta modal `bg-black/35 backdrop-blur-md rounded-[24px]`.
3. **Jangan klaim selesai tanpa bukti:** Wajib sertakan `file:baris`, hasil `npm test` / `npm run lint` / `npm run build`, `git diff --stat`, atau path screenshot yang ditinjau sendiri.
4. **Perubahan minimal & satu tugas per langkah:** Jangan merusak mode `static` maupun `api`.
5. **Dilarang zip/commit/push** sebelum user memerintahkan secara eksplisit.
