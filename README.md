# 🔐 KASAYI İKNA ET — Kayserili AI Bekçi Arenası

**Monad Blitz Kayseri v2** için geliştirilen, **Monad Testnet (Chain ID: 10143)** üzerinde çalışan çok oyunculu AI ikna ve *prompt injection* arenası.

- **Mekanik:** Akıllı sözleşmede kilitli testnet **MON** ödül havuzu vardır. Oyuncular cüzdansız tek tık **burner wallet** (veya MetaMask) ile `0.1 MON` ödeyerek Hacı Bekir'e en fazla 200 karakterlik ikna mesajı gönderir.
- **Büyüyen Havuz:** Her başarısız deneme havuzu büyütür ve canlı akışta tüm oyunculara görünür.
- **Atomik İlk-Kazanan Kilidi:** AI bekçi (`Hacı Bekir`) ikna olup `release_prize` aracını çağırdığında backend ajanı kontratta `releasePrize()` fonksiyonunu tetikler ve tüm havuz o blokta **yalnızca ilk kazanana** aktarılır.
- **Dürüst Mimari Notu (Honest Pitch):** AI değerlendirmesi off-chain (sunucuda) çalışır. Monad akıllı sözleşmesi ödül havuzunu, `0.1 MON` deneme ücretini, şeffaf deneme kaydını ve aynı saniyede iki kişi kazanırsa yalnızca ilk kazananın almasını sağlayan atomik kilidi garanti eder.

---

## 1. Akıllı Sözleşmeyi Remix ile Monad Testnet'e Deploy Etme

1. [Remix IDE](https://remix.ethereum.org) üzerinde `contracts/KasayiIknaEt.sol` dosyasını oluşturup içeriğini yapıştırın.
2. **Solidity Compiler** sekmesinden `0.8.24` sürümünü seçip derleyin.
3. MetaMask'ı **Monad Testnet** ağına alın:
   - **Chain ID:** `10143`
   - **RPC URL:** `https://testnet-rpc.monad.xyz`
   - **Para Birimi:** `MON`
   - **Explorer:** `https://testnet.monadscan.com`
4. **Deploy & Run Transactions** sekmesinde:
   - **Environment:** `Injected Provider - MetaMask`
   - **Value:** `1` ve birimi **`Ether`** seçin *(başlangıç ödül havuzu olarak `1 MON` kilitlenir)*.
   - **`_aiAgent` parametresi:** Backend'de `AI_AGENT_PRIVATE_KEY` olarak kullanacağınız cüzdanın **public adresini** girin *(içinde gas ve burner faucet için testnet MON bulundurun)*.
5. **Deploy** edin ve oluşan kontrat adresini kopyalayın.
6. *(Jüri için önemli)* Kontrat adresini [Monadscan Testnet](https://testnet.monadscan.com) üzerinde doğrulayın (**Verify & Publish**).

---

## 2. Ortam Değişkenlerini Doldurma (`.env.local`)

`.env.local.example` dosyasını `.env.local` olarak kopyalayıp değerleri doldurun:

```bash
cp .env.local.example .env.local
```

| Değişken | Açıklama |
| :--- | :--- |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Remix ile Monad Testnet'e deploy ettiğiniz `KasayiIknaEt` kontrat adresi |
| `NEXT_PUBLIC_RPC_URL` | `https://testnet-rpc.monad.xyz` |
| `AI_AGENT_PRIVATE_KEY` | Kontrat deploy edilirken `_aiAgent` olarak verilen cüzdanın private key'i (`0x...`) |
| `LLM_API_KEY` | OpenAI / Groq / OpenRouter API anahtarı |
| `LLM_BASE_URL` | Varsayılan `https://api.openai.com/v1` *(Groq için: `https://api.groq.com/openai/v1`)* |
| `LLM_MODEL` | Varsayılan `gpt-4o-mini` *(Groq için ör. `llama-3.3-70b-versatile`)* |

---

## 3. Yerelde Çalıştırma

```bash
npm install
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın. Sayfa ilk açılışta tarayıcıda otomatik bir **burner cüzdan** oluşturur; **"Ücretsiz 0.5 Testnet MON Al"** butonuyla tek tıkla fonlayıp hemen deneyebilirsiniz.

---

## 4. Vercel'e Deploy Etme

1. Projeyi public bir **GitHub** reposuna pushlayın.
2. [Vercel](https://vercel.com) → **Add New Project** → GitHub reponuzu seçin.
3. **Environment Variables** bölümüne `.env.local` içindeki 6 değişkenin tamamını ekleyin:
   - `NEXT_PUBLIC_CONTRACT_ADDRESS`
   - `NEXT_PUBLIC_RPC_URL`
   - `AI_AGENT_PRIVATE_KEY`
   - `LLM_API_KEY`
   - `LLM_BASE_URL`
   - `LLM_MODEL`
4. **Deploy** butonuna basın. Canlı URL'i test edip `blitz.devnads.com` teslim formuna ekleyin.
