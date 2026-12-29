/** Letak kira-kira wilayah cloud, untuk menaruh gangguan di peta. */
export const REGIONS: Record<string, [lat: number, lon: number, name: string]> = {
  "us-east-1": [38.95, -77.45, "Northern Virginia"], "us-east-2": [40.1, -82.8, "Ohio"], "us-west-1": [37.35, -121.95, "Northern California"], "us-west-2": [45.85, -119.6, "Oregon"],
  "ca-central-1": [45.5, -73.6, "Montreal"], "ca-west-1": [51.05, -114.07, "Calgary"], "mx-central-1": [20.6, -100.4, "Querétaro"], "sa-east-1": [-23.55, -46.63, "São Paulo"],
  "eu-west-1": [53.35, -6.26, "Dublin"], "eu-west-2": [51.5, -0.12, "London"], "eu-west-3": [48.86, 2.35, "Paris"], "eu-central-1": [50.11, 8.68, "Frankfurt"], "eu-central-2": [47.37, 8.54, "Zurich"],
  "eu-north-1": [59.33, 18.07, "Stockholm"], "eu-south-1": [45.46, 9.19, "Milan"], "eu-south-2": [41.65, -0.88, "Zaragoza"], "af-south-1": [-33.92, 18.42, "Cape Town"],
  "me-central-1": [24.45, 54.38, "UAE"], "me-south-1": [26.07, 50.55, "Bahrain"], "il-central-1": [32.08, 34.78, "Tel Aviv"], "ap-south-1": [19.08, 72.88, "Mumbai"], "ap-south-2": [17.39, 78.49, "Hyderabad"],
  "ap-southeast-1": [1.35, 103.82, "Singapore"], "ap-southeast-2": [-33.87, 151.21, "Sydney"], "ap-southeast-3": [-6.3, 107.1, "Jakarta"], "ap-southeast-4": [-37.81, 144.96, "Melbourne"],
  "ap-southeast-5": [3.14, 101.69, "Malaysia"], "ap-southeast-6": [-36.85, 174.76, "Auckland"], "ap-southeast-7": [13.76, 100.5, "Thailand"], "ap-northeast-1": [35.68, 139.69, "Tokyo"], "ap-northeast-2": [37.57, 126.98, "Seoul"],
  "ap-northeast-3": [34.69, 135.5, "Osaka"], "ap-east-1": [22.32, 114.17, "Hong Kong"], "ap-east-2": [25.03, 121.57, "Taipei"],
  "us-central1": [41.26, -95.86, "Iowa"], "us-east1": [33.2, -80.01, "South Carolina"], "us-east4": [38.95, -77.45, "Northern Virginia"], "us-east5": [39.96, -83, "Columbus"], "us-south1": [32.78, -96.8, "Dallas"],
  "us-west1": [45.59, -121.18, "Oregon"], "us-west2": [34.05, -118.24, "Los Angeles"], "us-west3": [40.76, -111.89, "Salt Lake City"], "us-west4": [36.17, -115.14, "Las Vegas"],
  "northamerica-northeast1": [45.5, -73.57, "Montreal"], "northamerica-northeast2": [43.65, -79.38, "Toronto"], "northamerica-south1": [20.59, -100.39, "Querétaro"], "southamerica-east1": [-23.55, -46.63, "São Paulo"], "southamerica-west1": [-33.45, -70.67, "Santiago"],
  "europe-west1": [50.45, 3.82, "Belgium"], "europe-west2": [51.5, -0.12, "London"], "europe-west3": [50.11, 8.68, "Frankfurt"], "europe-west4": [53.44, 6.83, "Netherlands"], "europe-west6": [47.37, 8.54, "Zurich"], "europe-west8": [45.46, 9.19, "Milan"],
  "europe-west9": [48.86, 2.35, "Paris"], "europe-west10": [52.52, 13.4, "Berlin"], "europe-west12": [45.07, 7.69, "Turin"], "europe-north1": [60.57, 27.19, "Finland"], "europe-north2": [59.33, 18.07, "Stockholm"], "europe-central2": [52.23, 21.01, "Warsaw"], "europe-southwest1": [40.42, -3.7, "Madrid"],
  "me-west1": [32.08, 34.78, "Tel Aviv"], "me-central1": [25.29, 51.53, "Doha"], "me-central2": [26.42, 50.09, "Dammam"], "africa-south1": [-26.2, 28.05, "Johannesburg"],
  "asia-east1": [24.05, 120.52, "Taiwan"], "asia-east2": [22.32, 114.17, "Hong Kong"], "asia-northeast1": [35.68, 139.69, "Tokyo"], "asia-northeast2": [34.69, 135.5, "Osaka"], "asia-northeast3": [37.57, 126.98, "Seoul"], "asia-south1": [19.08, 72.88, "Mumbai"],
  "asia-south2": [28.61, 77.21, "Delhi"], "asia-southeast1": [1.35, 103.82, "Singapore"], "asia-southeast2": [-6.21, 106.85, "Jakarta"], "australia-southeast1": [-33.87, 151.21, "Sydney"], "australia-southeast2": [-37.81, 144.96, "Melbourne"],
};
