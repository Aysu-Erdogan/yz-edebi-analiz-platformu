# UML Diyagramları

Diyagramlar [Mermaid](https://mermaid.js.org/) ile yazılmıştır, GitHub'da doğrudan görünür. Bitirme raporu için PNG/PDF olarak dışa aktarılabilir (örn. <https://mermaid.live>).

> Durum notu: Bu belge **çalışan sistemin** son halidir (F6, 21 Ara 2026); sınıf adları ve yöntemleri `Backend/src` ile, uçlar [openapi.yaml](../openapi.yaml) ile, tablolar [er.md](er.md) ile örtüşür. İleride yapılacak tek bileşen uzman puanı girişidir (kesikli çizgi).

## 1. Kullanım durumu diyagramı

Mermaid'de standart kullanım durumu simgesi yoktur, aktör ve kullanım durumları akış şeması ile gösterilmiştir. Ücretli işler (Karşılaştır, Yazdır) giriş ve kredi ister; toplu üretim ve yönetim işleri yalnızca yöneticiye açıktır.

```mermaid
flowchart LR
    ziyaretci(["Ziyaretçi<br/>(girişsiz)"])
    kullanici(["Kullanıcı<br/>(hesaplı)"])
    yonetici(["Yönetici"])
    uzman(["Uzman (ileride)"])
    llm(["YZ Sağlayıcıları<br/>OpenAI · Anthropic · Google<br/>hakem: DeepSeek"])

    subgraph sistem ["Nazire: YZ Edebi Analiz Platformu"]
        uc1("Metin kütüphanesini incele")
        uc2("Sonuçları ve istatistikleri gör")
        uc3("Rubriği görüntüle")
        uc4("Veriyi dışa aktar")
        uc5("Giriş yap")
        uc6("Metinleri karşılaştır<br/>(kredi harcar)")
        uc7("Tek model metin yazdır<br/>(kredi harcar)")
        uc8("Kullanıcıya kredi ver, kullanımı gör")
        uc9("Rubrik yükle, etkinleştir, çöpe at")
        uc10("Toplu üretim işi planla ve başlat")
        uc11("Site ayarlarını değiştir")
        uc12("Uzman puanı gir")
    end

    ziyaretci --> uc1
    ziyaretci --> uc2
    ziyaretci --> uc3
    ziyaretci --> uc4
    kullanici --> uc5
    kullanici --> uc6
    kullanici --> uc7
    yonetici --> uc5
    yonetici --> uc8
    yonetici --> uc9
    yonetici --> uc10
    yonetici --> uc11
    uzman -.-> uc12
    uc6 --> llm
    uc7 --> llm
    uc10 --> llm
```

## 2. Dağıtım ve bileşen diyagramı

```mermaid
flowchart LR
    tarayici["Tarayıcı<br/>React arayüzü"]

    subgraph docker ["Docker Compose"]
        nginx["frontend<br/>nginx: statik dosyalar + /api vekili"]
        api["backend<br/>Express + TypeScript<br/>açılışta: migration, tohum, demo veri<br/>sunucu içi toplu iş işçisi"]
        db[("db<br/>MySQL 8")]
    end

    subgraph dis ["Dış servisler"]
        openai["OpenAI API"]
        anthropic["Anthropic API"]
        google["Google Gemini API"]
        deepseek["DeepSeek API<br/>(sabit hakem)"]
    end

    tarayici -- "HTTP :8080" --> nginx
    nginx -- "/api/* → :3000" --> api
    api -- "Prisma / MySQL" --> db
    api -- "HTTPS" --> openai
    api -- "HTTPS" --> anthropic
    api -- "HTTPS" --> google
    api -- "HTTPS" --> deepseek
```

## 3. Sınıf diyagramı (backend çekirdeği)

Servisler birer fabrika işleviyle kurulur (`createRubricService(...)` gibi) ve bağımlılıklarını dışarıdan alır; diyagramda her biri bir sınıf olarak gösterilmiştir. Depolar (`Prisma…Repository`) ve HTTP yönlendiricileri sadeleştirme için çizilmemiştir. Kaynak: `Backend/src/providers`, `services`, `domain`.

```mermaid
classDiagram
    class LLMProvider {
        <<interface>>
        +id ProviderId
        +generateText(request) GenerateResult
        +generateJson(request) JsonResult
    }
    class OpenAIProvider
    class AnthropicProvider
    class GoogleProvider
    class DeepSeekProvider
    class MockProvider

    LLMProvider <|.. OpenAIProvider
    LLMProvider <|.. AnthropicProvider
    LLMProvider <|.. GoogleProvider
    LLMProvider <|.. DeepSeekProvider
    LLMProvider <|.. MockProvider

    class ProviderRegistry {
        <<interface>>
        +get(id) LLMProvider
    }
    class RubricService {
        +importRubric(raw) Rubric
        +activateRubric(id) void
        +getActiveRubric(genre) Rubric
        +trashRubric(id) void
        +restoreRubric(id) void
        +markUsed(id) void
    }
    class PromptTemplateService {
        +createTemplate(raw) Template
        +getLatest(kind) Template
    }
    class GenerationService {
        +generate(raw) GenerationRunResult
    }
    class EvaluationService {
        +evaluate(raw) EvaluationResult
    }
    class ComparisonService {
        +compare(raw, gate) ComparisonResult
    }
    class GenerationPreviewService {
        +preview(raw, gate) PreviewResult
    }
    class CreditService {
        +hold(userId, estimateUsd, reason) Hold
        +adjust(userId, raw) void
        +balancesUsd() Balance
    }
    class UsageService {
        +record(event) void
        +summary() UsageSummary
    }
    class JobService {
        +planGenerate(raw) JobPlan
        +startGenerate(raw) Job
        +get(id) Job
    }
    class JobRunner {
        +recover() number
        +runNext() boolean
        +start() void
        +stop() void
    }
    class JobRepository {
        <<interface>>
        +enqueue(input) StoredJob
        +claimNext(types) StoredJob
        +complete(id, result) void
        +fail(id, error) void
        +requeueInterrupted() number
    }
    class GenerateBatchHandler {
        <<JobHandler>>
    }
    class EvaluateBatchHandler {
        <<JobHandler>>
    }
    note for EvaluateBatchHandler "Yalnızca komut satırından çalışır"
    class Scoring {
        <<modül>>
        +normalizeScore(score, scale) number
        +weightedTotal(rubric, scores) number
    }
    class JudgePrompt {
        <<modül>>
        +judgeVars(input) Vars
        +judgeOutputSchema(rubric) ZodSchema
        +neutralizeText(text) string
    }
    class Stats {
        <<modül>>
        +describe(values) Descriptive
        +kruskalWallis(groups) TestResult
        +mannWhitney(a, b) TestResult
        +holm(pValues) number[]
    }

    ProviderRegistry --> LLMProvider
    GenerationService --> ProviderRegistry
    GenerationService --> PromptTemplateService
    EvaluationService --> ProviderRegistry
    EvaluationService --> RubricService
    EvaluationService --> PromptTemplateService
    EvaluationService ..> Scoring
    EvaluationService ..> JudgePrompt
    ComparisonService --> EvaluationService
    ComparisonService --> RubricService
    ComparisonService --> ProviderRegistry
    GenerationPreviewService --> ProviderRegistry
    GenerationPreviewService --> PromptTemplateService
    ComparisonService ..> CreditService : kapı (hold)
    GenerationPreviewService ..> CreditService : kapı (hold)
    ComparisonService ..> UsageService : kayıt
    GenerationPreviewService ..> UsageService : kayıt
    JobService --> JobRepository : kuyruğa ekler
    JobRunner --> JobRepository : işi alır, bitirir
    JobRunner --> GenerateBatchHandler
    JobRunner --> EvaluateBatchHandler
    GenerateBatchHandler --> GenerationService
    EvaluateBatchHandler --> EvaluationService
```

## 4. Sıralama diyagramı: toplu üretim

Panelden başlatılan iş iki adımdır: önce plan (hiçbir sağlayıcı çağrılmaz), sonra başlatma ([ADR 0017](../adr/0017-sunucu-ici-is-isci.md)). İşçi sunucuyla birlikte çalışır. Puanlama toplu işi (`evaluate_batch`) bugün yalnızca komut satırından çalışır.

```mermaid
sequenceDiagram
    actor Y as Yönetici
    participant UI as Arayüz
    participant API as Backend
    participant J as JobService
    participant R as JobRunner (işçi)
    participant G as GenerationService
    participant P as LLMProvider
    participant DB as MySQL

    Y->>UI: Modelleri, türleri, temaları, tekrarı ve bütçeyi seç
    UI->>API: POST /admin/jobs/generate/plan
    API->>J: planGenerate
    J-->>UI: öğe sayısı, şeritler, tahmini süre, en kötü maliyet (çağrı yok)
    Y->>UI: Planı onayla ve başlat
    UI->>API: POST /admin/jobs/generate
    API->>J: startGenerate (planı yeniden hesaplar, engel var mı bakar)
    alt Engel var (bütçe yok, bitmemiş iş)
        J-->>UI: 400 ya da 409, hiçbir şey eklenmez
    else Engel yok
        J->>DB: Job kaydı (pending, şablon sabitlenmiş)
        API-->>UI: 201 + iş
    end
    loop İşçi kuyruğu yoklar
        R->>DB: Sıradaki pending işi al (running)
        loop Her sağlayıcı kendi şeridinde sırayla, şeritler paralel
            R->>G: generate(tür, tema, model, tekrar)
            G->>P: generateText(prompt)
            P-->>G: metin, token, süre
            G->>DB: Generation + Text (succeeded) ya da Generation (failed, neden)
            R->>DB: done / failed sayaçları
        end
        R->>DB: İş bitti (succeeded) ya da bütçe doldu (failed, neden)
    end
    UI->>API: GET /admin/jobs/:id (ilerleme)
    API-->>UI: done / failed / total
```

## 5. Durum diyagramı: üretim, değerlendirme ve iş durumları

`generations`, `evaluations` ve `jobs` kayıtları aynı dört durumu kullanır. Başarısız kayıt silinmez ve sessizce yeniden denenmez ([ADR 0004](../adr/0004-sessiz-fallback-yok.md)); yeniden deneme yeni bir kayıttır. Yalnızca **iş** kaydı, sunucu kapanınca ya da çökünce bekleyene döner.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> running: işçi aldı
    running --> succeeded: geçerli sonuç
    running --> failed: hata, geçersiz çıktı ya da bütçe doldu
    running --> pending: yalnızca iş için, sunucu kapandı ya da çöktü
    succeeded --> [*]
    failed --> [*]
```

## 6. Etkinlik diyagramı: bir metnin değerlendirilmesi

```mermaid
flowchart TD
    basla(["Başla"]) --> rubrik["Etkin rubriği al"]
    rubrik --> prompt["Kör yargıç prompt'unu kur<br/>(model adı yok, metin ayırıcılı)"]
    prompt --> cagri["Yargıç modeli çağır"]
    cagri --> hata{"Sağlayıcı hatası?"}
    hata -- "Evet (429/5xx)" --> tekrar["Geri çekilmeyle yeniden dene"]
    tekrar --> cagri
    hata -- "Hayır" --> dogrula{"zod doğrulaması geçti mi?<br/>(sayı, ölçek içinde, tüm kriterler)"}
    dogrula -- "Hayır" --> bir{"İlk deneme mi?"}
    bir -- "Evet" --> cagri
    bir -- "Hayır" --> basarisiz["Evaluation = failed + neden"]
    dogrula -- "Evet" --> toplam["Ağırlıklı toplam, 0-100'e normalleştir"]
    toplam --> kaydet["Evaluation = succeeded + puanlar"]
    kaydet --> bitir(["Bitir"])
    basarisiz --> bitir
```
