"""
operator_dc.py - Menyamakan nama operator data center.

Di OpenStreetMap satu perusahaan bisa ditulis belasan cara ("AWS", "Amazon",
"Amazon Data Services, Inc."). Daftar di bawah memetakan semuanya ke satu nama
dan satu segmen usaha. Urutan penting: pola pertama yang cocok yang dipakai.

Segmen:
  cloud    penyedia cloud dan perusahaan internet yang memakai gedungnya sendiri
  ai       kampus komputasi AI (neocloud, laboratorium AI)
  colo     kolokasi / wholesale, menyewakan ruang dan daya ke banyak penyewa
  telecom  operator telekomunikasi
  other    bank, kampus, pemerintah, dan lainnya
"""

from __future__ import annotations

import re

POLA: list[tuple[str, str, str]] = [
    # --- cloud ---
    (r"\bamazon\b|\baws\b|アマゾン|亚马逊", "Amazon Web Services", "cloud"),
    (r"\bmicrosoft\b|\bazure\b", "Microsoft", "cloud"),
    (r"\bgoogle\b|\balphabet\b", "Google", "cloud"),
    (r"\bmeta\b(?! ?dc)|\bfacebook\b|meta platforms", "Meta", "cloud"),
    (r"^apple\b", "Apple", "cloud"),
    (r"\boracle\b", "Oracle", "cloud"),
    (r"alibaba|阿里", "Alibaba Cloud", "cloud"),
    (r"tencent|腾讯", "Tencent", "cloud"),
    (r"bytedance|字节", "ByteDance", "cloud"),
    (r"huawei|华为", "Huawei", "cloud"),
    (r"\bovh", "OVHcloud", "cloud"),
    (r"\bibm\b", "IBM", "cloud"),
    (r"hetzner", "Hetzner", "cloud"),
    (r"yandex|яндекс", "Yandex", "cloud"),
    (r"^x\b|twitter", "X", "cloud"),
    (r"ebay", "eBay", "cloud"),
    (r"^linkedin", "LinkedIn", "cloud"),
    (r"scaleway|iliad|opcore", "OPCORE (iliad)", "colo"),
    # --- ai ---
    (r"spacexai|spacexsi|\bxai\b|colossus", "SpaceXAI", "ai"),
    (r"coreweave", "CoreWeave", "ai"),
    (r"crusoe", "Crusoe", "ai"),
    (r"nebius", "Nebius", "ai"),
    (r"nscale", "Nscale", "ai"),
    (r"applied digital", "Applied Digital", "ai"),
    (r"firmus", "Firmus", "ai"),
    (r"^g42|khazna", "Khazna (G42)", "ai"),
    # --- colo ---
    (r"equinix", "Equinix", "colo"),
    (r"digital realty|interxion|mc digital realty|teraco|ascenty", "Digital Realty", "colo"),
    (r"\bntt\b(?!.*docomo)|ragingwire|e-shelter|netmagic", "NTT Global Data Centers", "colo"),
    (r"cyrusone", "CyrusOne", "colo"),
    (r"\bqts\b|quality technology", "QTS", "colo"),
    (r"flexential", "Flexential", "colo"),
    (r"vantage", "Vantage", "colo"),
    (r"^stack\b|stack infra", "STACK Infrastructure", "colo"),
    (r"edgeconnex|graha teknologi nusantara|^gtn\b", "EdgeConneX", "colo"),
    (r"cloudhq", "CloudHQ", "colo"),
    (r"databank", "DataBank", "colo"),
    (r"^switch\b", "Switch", "colo"),
    (r"coresite", "CoreSite", "colo"),
    (r"atnorth", "atNorth", "colo"),
    (r"iron mountain", "Iron Mountain", "colo"),
    (r"centersquare|csquare|cyxtera|evoque", "Centersquare", "colo"),
    (r"northc", "NorthC", "colo"),
    (r"cologix", "Cologix", "colo"),
    (r"nextdc", "NEXTDC", "colo"),
    (r"telehouse", "Telehouse", "colo"),
    (r"sabey", "Sabey", "colo"),
    (r"compass", "Compass Datacenters", "colo"),
    (r"airtrunk", "AirTrunk", "colo"),
    (r"dartpoints", "DartPoints", "colo"),
    (r"pulsant", "Pulsant", "colo"),
    (r"^data ?4\b", "DATA4", "colo"),
    (r"^ark\b", "Ark Data Centres", "colo"),
    (r"^cdc\b|canberra data", "CDC Data Centres", "colo"),
    (r"datacenter united", "Datacenter United", "colo"),
    (r"^kio\b|kio networks", "KIO", "colo"),
    (r"virtus", "VIRTUS", "colo"),
    (r"^scala\b", "Scala Data Centers", "colo"),
    (r"aligned|odata\b", "Aligned", "colo"),
    (r"keppel", "Keppel", "colo"),
    (r"^h5\b", "H5 Data Centers", "colo"),
    (r"global switch", "Global Switch", "colo"),
    (r"tierpoint", "TierPoint", "colo"),
    (r"^t5\b", "T5 Data Centers", "colo"),
    (r"^colt\b", "Colt", "colo"),
    (r"singapore technologies telemedia|st telemedia|stt gdc|^stt\b", "STT GDC", "colo"),
    (r"^prime\b", "Prime Data Centers", "colo"),
    (r"nlighten", "nLighten", "colo"),
    (r"yondr", "Yondr", "colo"),
    (r"kao data", "Kao Data", "colo"),
    (r"verne", "Verne", "colo"),
    (r"etix", "Etix Everywhere", "colo"),
    (r"nabiax", "Nabiax", "colo"),
    (r"^edged", "Edged", "colo"),
    (r"corscale", "Corscale", "colo"),
    (r"africa data cent", "Africa Data Centres", "colo"),
    (r"maincubes", "maincubes", "colo"),
    (r"green mountain", "Green Mountain", "colo"),
    (r"atlasedge", "AtlasEdge", "colo"),
    (r"bridge data", "Bridge Data Centres", "colo"),
    (r"dayone|^gds\b", "DayOne", "colo"),
    (r"princeton digital|^pdg\b", "Princeton Digital Group", "colo"),
    (r"^bdx\b|big data exchange", "BDx", "colo"),
    (r"digital edge|^edge dc|indonet", "Digital Edge", "colo"),
    (r"dci indonesia", "DCI Indonesia", "colo"),
    (r"neutradc|telkomsigma|telkom indonesia", "NeutraDC (Telkom)", "colo"),
    (r"nxera|singtel", "Nxera (Singtel)", "colo"),
    (r"empyrion", "Empyrion Digital", "colo"),
    (r"spacedc", "SpaceDC", "colo"),
    (r"edgnex|damac", "EDGNEX (DAMAC)", "colo"),
    (r"ytl", "YTL", "colo"),
    (r"adaniconnex|adani", "AdaniConneX", "colo"),
    (r"ctrls", "CtrlS", "colo"),
    (r"yotta", "Yotta", "colo"),
    (r"nxtra|airtel", "Nxtra (Airtel)", "colo"),
    (r"sify", "Sify", "colo"),
    (r"powerhouse", "PowerHouse", "colo"),
    (r"^stream\b", "Stream Data Centers", "colo"),
    (r"skybox", "Skybox", "colo"),
    (r"novva", "Novva", "colo"),
    (r"edgecore", "EdgeCore", "colo"),
    (r"tract\b", "Tract", "colo"),
    (r"start campus", "Start Campus", "colo"),
    (r"estruxture", "eStruxture", "colo"),
    (r"beyond\.? ?gov|21vianet|vnet\b|世纪互联", "VNET", "colo"),
    (r"chindata|秦淮", "Chindata", "colo"),
    (r"idc ?frontier|idcフロンティア", "IDC Frontier", "colo"),
    (r"leaseweb", "Leaseweb", "colo"),
    (r"rackspace", "Rackspace", "colo"),
    (r"365 data", "365 Data Centers", "colo"),
    (r"dc ?blox", "DC BLOX", "colo"),
    (r"expedient", "Expedient", "colo"),
    (r"element critical", "Element Critical", "colo"),
    (r"serverfarm", "Serverfarm", "colo"),
    (r"ixcellerate", "IXcellerate", "colo"),
    (r"noris network", "noris network", "colo"),
    (r"macquarie", "Macquarie Data Centres", "colo"),
    (r"menlo digital", "Menlo Digital", "colo"),
    (r"digital edge", "Digital Edge", "colo"),
    (r"sk broadband", "SK Broadband", "telecom"),
    (r"^lg ?u|lg유플러스", "LG U+", "telecom"),
    (r"^kt\b|케이티", "KT", "telecom"),
    # --- telecom ---
    (r"bouygues t", "Bouygues Telecom", "telecom"),
    (r"^sfr\b", "SFR", "telecom"),
    (r"^orange\b", "Orange", "telecom"),
    (r"lumen|centurylink|level ?3", "Lumen", "telecom"),
    (r"verizon", "Verizon", "telecom"),
    (r"at&t", "AT&T", "telecom"),
    (r"cogent", "Cogent", "telecom"),
    (r"telstra", "Telstra", "telecom"),
    (r"vodafone|vodaphone", "Vodafone", "telecom"),
    (r"deutsche telekom|t-systems|telekom deutschland", "Deutsche Telekom", "telecom"),
    (r"中国移动|china mobile", "China Mobile", "telecom"),
    (r"中国电信|china telecom", "China Telecom", "telecom"),
    (r"中国联通|china unicom", "China Unicom", "telecom"),
    (r"docomo", "NTT Docomo", "telecom"),
    (r"kddi", "KDDI", "telecom"),
    (r"softbank|ソフトバンク", "SoftBank", "telecom"),
    (r"telef[oó]nica|movistar", "Telefónica", "telecom"),
    (r"rostelecom|ростелеком", "Rostelecom", "telecom"),
    (r"turkcell", "Turkcell", "telecom"),
    (r"tata comm", "Tata Communications", "telecom"),
    (r"^bt\b|bt ireland", "BT", "telecom"),
    (r"comcast", "Comcast", "telecom"),
    (r"cantv", "CANTV", "telecom"),
    (r"biznet", "Biznet", "telecom"),
]
_KOMPILASI = [(re.compile(p, re.I), n, s) for p, n, s in POLA]


def samakan(teks: str | None) -> tuple[str | None, str]:
    """Kembalikan (nama operator baku, segmen). Teks kosong menjadi (None, 'other')."""
    t = (teks or "").strip()
    if not t:
        return None, "other"
    for pola, nama, segmen in _KOMPILASI:
        if pola.search(t):
            return nama, segmen
    return t, "other"


def dari_nama(nama: str | None) -> tuple[str | None, str]:
    """Tebak operator dari nama gedung; hanya mengembalikan operator yang sudah dikenal."""
    t = (nama or "").strip()
    for pola, n, segmen in _KOMPILASI:
        if t and pola.search(t):
            return n, segmen
    return None, "other"
