export type BilgiKartingQuestion = {
  id: number;
  type: "Easy" | "Medium" | "Hard";
  category: string;
  question: string;
  options: [string, string, string, string];
  answer: number;
};

export const BILGI_KARTING_QUESTIONS: BilgiKartingQuestion[] = [
  { id: 1, type: "Easy", category: "Sosyal Bilgiler", question: "Türkiye'nin başkenti neresidir?", options: ["İstanbul", "Ankara", "İzmir", "Bursa"], answer: 1 },
  { id: 2, type: "Easy", category: "Genel Kültür", question: "Bir haftada kaç gün vardır?", options: ["5", "6", "7", "8"], answer: 2 },
  { id: 3, type: "Easy", category: "Matematik", question: "2 + 3 kaçtır?", options: ["4", "5", "6", "7"], answer: 1 },
  { id: 4, type: "Easy", category: "Fen", question: "Su, deniz seviyesinde yaklaşık kaç derecede donar?", options: ["0 °C", "10 °C", "50 °C", "100 °C"], answer: 0 },
  { id: 5, type: "Easy", category: "Fen", question: "Güneş hangi yönden doğar?", options: ["Batı", "Kuzey", "Güney", "Doğu"], answer: 3 },
  { id: 6, type: "Easy", category: "Genel Kültür", question: "Bir yılda kaç ay vardır?", options: ["10", "11", "12", "13"], answer: 2 },
  { id: 7, type: "Easy", category: "Fen", question: "Dünya'nın doğal uydusu hangisidir?", options: ["Mars", "Venüs", "Ay", "Güneş"], answer: 2 },
  { id: 8, type: "Easy", category: "Matematik", question: "5 × 2 kaçtır?", options: ["7", "8", "10", "12"], answer: 2 },
  { id: 9, type: "Easy", category: "Türkçe", question: "Türk alfabesinin ilk harfi hangisidir?", options: ["A", "B", "C", "Ç"], answer: 0 },
  { id: 10, type: "Easy", category: "Doğa", question: "Bitkiler fotosentez sırasında havadan hangi gazı alır?", options: ["Oksijen", "Azot", "Karbondioksit", "Hidrojen"], answer: 2 },
];
