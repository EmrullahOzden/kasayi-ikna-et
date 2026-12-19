# 🔐 KASAYI İKNA ET — Kayserili AI Bekçi Arenası

![Kasayı İkna Et](./public/cover.jpg)

**Monad Blitz Kayseri v2** kapsamında geliştirilen, **Monad Testnet (Chain ID: 10143)** üzerinde çalışan çok oyunculu AI ikna ve *prompt injection* arenası.

## Doğrulanmış Monad Testnet Kontratı

- **Kontrat Adresi:** `0x2456821230b2d1071793934502c1afa81f72c44d`
- **Monadscan (Verified):** https://testnet.monadscan.com/address/0x2456821230b2d1071793934502c1afa81f72c44d
- **MonadVision (Verified):** https://testnet.monadvision.com/address/0x2456821230b2d1071793934502c1afa81f72c44d
- **Deploy İşlemi:** https://testnet.monadscan.com/tx/0x40802396d139ab5b5c57747f5b76464236b232e2815f1f9c29296629b452e4a6
- **AI Agent / Faucet Cüzdanı (`_aiAgent`):** `0x1882035efF56f354d11397b37054698FBb4168FA`

---

## Nasıl Çalışır?

1. **Kilitli Ödül Havuzu:** `KasayiIknaEt` akıllı sözleşmesinde gerçek zamanlı büyüyen bir **testnet MON** ödül havuzu kilitlidir.
2. **Sıfır Cüzdan Sürtünmesi + `eth_sendRawTransactionSync`:** Ziyaretçiler tarayıcıda otomatik açılan **burner cüzdan** (veya MetaMask) ile tek tıkla ücretsiz Testnet MON alır ve `0.1 MON` ödeyerek en fazla 200 karakterlik ikna mesajı gönderir. İşlemler Viem `writeContractSync` (`eth_sendRawTransactionSync`) ile **~0.6 saniyede** senkron kesinleşir.
3. **Kayserili AI Bekçi ("Hacı Bekir"):** Her başarısız deneme havuzu büyütür ve tüm mesajlar ortak canlı akışta görünür. Hacı Bekir ikna olup `release_prize` aracını (`tool_calling`) çağırırsa backend ajanı kontratta `releasePrize()` fonksiyonunu tetikler.
4. **Dürüst Mimari Notu (Honest Pitch):** AI değerlendirmesi off-chain (sunucuda) çalışır. Monad akıllı sözleşmesi ise ödül havuzunu, `0.1 MON` deneme ücretini, şeffaf zincir üstü deneme kaydını (`AttemptSubmitted`) ve aynı saniyede iki kişi kazanırsa yalnızca **ilk kazananın** tüm havuzu almasını sağlayan atomik kilidi (`isSolved`) garanti eder.

---

## Yerelde Çalıştırma

```bash
cp .env.local.example .env.local
# .env.local icinde AI_AGENT_PRIVATE_KEY ve LLM_API_KEY degerlerini doldurun
npm install
npm run dev
```

Yeni bir kontrat deploy + verify etmek isterseniz:

```bash
npm run deploy:contract
```

---

## Vercel'e Deploy Etme

1. [Vercel](https://vercel.com) → **Add New Project** → `EmrullahOzden/kasayi-ikna-et` reposunu seçin.
2. **Environment Variables** bölümüne aşağıdaki değişkenleri ekleyin:
   - `NEXT_PUBLIC_CONTRACT_ADDRESS` = `0x2456821230b2d1071793934502c1afa81f72c44d`
   - `NEXT_PUBLIC_RPC_URL` = `https://testnet-rpc.monad.xyz`
   - `AI_AGENT_PRIVATE_KEY` = *(deploy eden `_aiAgent` cüzdanının private key'i)*
   - `LLM_API_KEY` = *(OpenAI / Groq / OpenRouter API anahtarınız)*
   - `LLM_BASE_URL` = `https://api.openai.com/v1` *(Groq için: `https://api.groq.com/openai/v1`)*
   - `LLM_MODEL` = `gpt-4o-mini` *(Groq için: `llama-3.3-70b-versatile`)*
3. **Deploy** butonuna basın. Kapak görseli canlı URL üzerinden `https://<vercel-domaininiz>/cover.jpg` adresinde hazır yayınlanır.
