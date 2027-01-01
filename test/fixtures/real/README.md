# South Shore Fintech: real public manifests used for testing

Collected January 1, 2027 (CT). Nothing here came from a customer. Every file is either a real bill of lading filed as a public court exhibit, or a manifest reconstructed only from facts in a public government enforcement document.

## Where the real bills of lading came from

- US Customs bill-of-lading data (AMS/ACE) is public in principle, but CBP sells the daily files (about $100/day per reseller descriptions) and rejected a FOIA request for bulk records (Data Liberation Project, April 2023). Not used.
- ImportYeti shows public BOL data, but its terms (section 6.2) forbid robots, scripts or automated retrieval, and section 6.4 forbids use for a competitive product. Not used.
- Public federal court exhibits on CourtListener/RECAP do contain real bills of lading. These were used. Court records are public.

## Files in manifests/

| File | What it is | Source | Document date | Type |
|---|---|---|---|---|
| 01_seastar_SJUHAW215ELZ046_sanjuan_to_portelizabeth.pdf | Sea Star Line B/L SJUHAW215ELZ046, Baxter Healthcare Corp. of PR (Catano) to BW Montgomery c/o Allegiance, notify Baxter Healthcare c/o Schneider Logistics, vessel HAWAII, San Juan PR to Port Elizabeth NJ, medical devices | Sea Star Line, LLC v. Emerald Equipment Leasing, Inc., D. Del. 1:05-cv-00245, Doc 151-26 (Exhibit Part 3), page 2: https://storage.courtlistener.com/recap/gov.uscourts.ded.34727.151.25.pdf | B/L dated 05/13/02; filed 12/07/2007 | Verbatim public court exhibit (scanned page, split out) |
| 02_seastar_SJUELM200JAX070_sanjuan_to_jacksonville.pdf | Sea Star B/L SJUELM200JAX070, Baxter Healthcare Corp. of PR to CA Ontario DC c/o Allegiance, vessel EL MORRO, San Juan PR to Jacksonville FL | Same exhibit, page 3 | 05/13/02 | Verbatim (scanned) |
| 03_seastar_SJUELY261PEV020_sanjuan_to_porteverglades.pdf | Sea Star B/L SJUELY261PEV020, Baxter Healthcare Corp. of PR to Allegiance Healthcare (Weston FL), vessel EL YUNQUE, San Juan PR to Port Everglades FL | Same exhibit, page 10 | 02/2002 | Verbatim (scanned) |
| 04_navieras_RV80563_sanjuan_to_montgomery.pdf | Navieras/Sea Star host fax B/L RV80563, Baxter Healthcare Corp to Baxter Healthcare Corp Northeast Distribution Center (Montgomery NY), vessel HUMACAO, San Juan to Elizabeth (final Montgomery NY) | Same exhibit, page 15 | 04/29/02 | Verbatim (scanned) |
| 05_navieras_RV80635_sanjuan_to_memphis.pdf | Navieras/Sea Star host fax B/L RV80635, Baxter Healthcare Corp to Baxter Healthcare Corp (Memphis TN), vessel MAYAGUEZ, San Juan to Jacksonville (final Memphis) | Doc 151-31 (Exhibit Part A), page 9: https://storage.courtlistener.com/recap/gov.uscourts.ded.34727.151.30.pdf | 04/30/02 | Verbatim (scanned) |
| 06_crowley_HBL99171US_miami_to_kingston.pdf | Crowley Logistics B/L HBL99171US, Rapid Ocean Freight Inc (Hollywood FL) to Smith Freight Forwarding (Kingston, Jamaica), vessel AS SAMANTA, Miami to Kingston, 1 crate | Crowley Logistics, Inc. v. Rapid Ocean Freight, Inc., S.D. Fla. 1:26-cv-23377, Doc 1-2 (Exhibit B), page 2: https://storage.courtlistener.com/recap/gov.uscourts.flsd.714289/gov.uscourts.flsd.714289.1.2.pdf | 05/10/2024; entered 05/13/2026 | Verbatim (scanned) |
| 07_crowley_HBL106395US_miami_to_kingston.pdf | Crowley B/L HBL106395US, Rapid Ocean Freight Inc to Beeput Irving Freight Forwarding (Kingston), notify "same as above", vessel SEABOARD GARDENIA, Miami to Kingston, food & household items | Same exhibit, page 6 | 07/19/2024 | Verbatim (scanned) |
| 08_congenbill_BL3_riohaina_to_belize.pdf | Congenbill B/L No. 3, Fertilizer Corporation of America (Miami) to Prosser Fertilizer & Agrotec Co. Ltd. (Belize City), vessel MV BALSA 86, Rio Haina, Dominican Republic to Belize City, diammonium phosphate in bulk | Prosser Fertilizer & Agrotec Co., LTD. v. Nitron Group Corporation, D. Conn. 3:18-cv-01373, Doc 1-2 (Exhibit B), page 2: https://storage.courtlistener.com/recap/gov.uscourts.ctd.127598/gov.uscourts.ctd.127598.1.2_3.pdf | 12/15/2017; filed 08/14/2018 | Verbatim (PDF with text layer) |
| 09_torshare_CSSZCC170711_yantian_to_losangeles.pdf | B/L CSSZCC170711, Torshare Ltd. (Shenzhen) to IGLO LLC (Fort Worth TX), notify Gramter Intl. (USA) LAX office "same as consignee", vessel MOL BEACON, Yantian China to Los Angeles, LED panel lighting | Torshare LTD v. IGLO, LLC, N.D. Tex. 4:22-cv-00482, Doc 19-2 (Exhibit 2), page 3: https://storage.courtlistener.com/recap/gov.uscourts.txnd.363351/gov.uscourts.txnd.363351.19.2.pdf | on board 07/26/2017; filed 09/16/2022 | Verbatim (PDF with text layer, no field labels) |
| 10_RECONSTRUCTED_ofac_chisu_ulaex_cuba_cienfuegos.txt | Shipper/exporter Union Latinoamericana de Explosivos (ULAEX), La Campana Manicaragua, Villa Clara, Cuba; port of loading Cienfuegos, Cuba; Cuban-origin explosives; imported into Suriname. Consignee and vessel not stated in the source. | OFAC Enforcement Release, April 21, 2022, Chisu International Corporation: https://ofac.treasury.gov/system/files/126/20220421_chisu.pdf | Release 04/21/2022 | RECONSTRUCTED from public OFAC release |
| 11_RECONSTRUCTED_treasury_pdvsa_swissoil_elemento.txt | Shipper Petroleos de Venezuela, S.A. (PdVSA); consignee Swissoil Trading SA; notify Elemento Ltd; Venezuelan-origin crude oil. Vessel not named for these shipments in the source. | U.S. Treasury press release, January 19, 2021, "Treasury Targets Venezuelan Oil Sector Sanctions Evasion Network": https://home.treasury.gov/news/press-releases/sm1239 | 01/19/2021 | RECONSTRUCTED from public Treasury release |
| 12_RECONSTRUCTED_treasury_vessel_baliar_imo9192258.txt | Vessel BALIAR, IMO 9192258, Liberia flag, managed/operated by Fides Ship Management LLC; release says the listed vessels recently lifted Venezuelan oil. Shipper, consignee, discharge port not stated. | Same Treasury release | 01/19/2021 | RECONSTRUCTED from public Treasury release |

## Other folders

- raw_sources/: the full original court exhibits and government documents, plus the OFAC SDN list downloaded 2027-01-01 to check which names are listed today.
- manifests_png/: the 7 scanned pages rendered as PNG (200 dpi), as a broker might upload a page image.
- manifests_imageonly_pdf/: the same 7 scans rebuilt as image-only PDFs with the court header text removed, to test whether OCR runs when there is no text layer.
- local_ocr_text/: text read from the 7 scans by running the same OCR engine the app uses (tesseract.js) on this computer, because the live app's OCR failed. Pasted into the app's paste box.
- api_responses*/: raw JSON responses from the live app for every run.
- api_responses_details.txt: readable dump of screening, investigator and vessel findings.
- results.md: findings.

## Notes

- The Sea Star / Navieras bills are Puerto Rico to US mainland lanes (San Juan to Jacksonville, Port Everglades, Port Elizabeth). The Crowley bills are Miami to Kingston, Jamaica. The fertilizer bill has a Miami shipper on a Dominican Republic to Belize voyage. No public Virgin Islands bill of lading was found in court exhibits during this search.
- Cases 10-12 are not original bills of lading. They use only facts stated in the cited government documents, and fields the documents do not state are marked "not stated in source".
