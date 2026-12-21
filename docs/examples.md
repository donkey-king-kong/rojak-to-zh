# Example set (reviewed)

Reference translations used to judge quality. **Status: reviewed by the owner (2026-12-21).** If a translation stops sounding like something you'd actually say, fix it here.

How it's used (see GLOSSARY.md: *Example set*, *Reference translation*):
- **Automatic checks** run on every change. They only test the hard rules in the "Checks" column, not wording.
- **Owner read-through**: whenever the translator instructions change, compare new output against the reference by eye. A reference is one good answer, not the only correct one.

Check codes:
- `zh`: output is mainly Chinese characters
- `no-particle`: no leftover *lah / leh / lor / meh / ah* as Latin text
- `keep:<word>`: output contains that English word as-is
- `no-keep:<word>`: output does not contain that English word
- `keep` / `no-keep` matching ignores case (MRT = mrt, OK = ok)
- `polite`: output uses polite forms (e.g. 您, 麻烦, 请)

Varieties: **M** = Mainland, **S** = Singapore/Malaysia.

| # | Source text | Var | Tone | Reference translation | Checks |
|---|---|---|---|---|---|
| 1 | Wah this chicken rice damn shiok lah! | M | casual | 哇，这个鸡饭也太好吃了吧！ | zh, no-particle, no-keep:shiok |
| 2 | Wah this chicken rice damn shiok lah! | S | casual | 哇，这个鸡饭好好吃啊！ | zh, no-particle |
| 3 | Can tapau or not? | M | casual | 能打包吗？ | zh, no-keep:tapau |
| 4 | Paiseh ah, I late a bit, wait for me ok? | M | casual | 不好意思啊，我要晚一点到，等我一下好吗？ | zh, no-particle, no-keep:paiseh |
| 5 | Paiseh ah, I late a bit, wait for me ok? | S | casual | 不好意思啊，我会迟一点到，等我一下ok？ | zh, no-particle, no-keep:paiseh |
| 6 | You eat already? | M | casual | 你吃了吗？ | zh |
| 7 | Don't so kiasu lah, sure got seat one. | M | casual | 别那么着急啦，肯定有位子的。 | zh, no-particle, no-keep:kiasu |
| 8 | Wah lao eh, the MRT breakdown again. | M | casual | 我的天，地铁又出故障了。 | zh, no-keep:MRT |
| 9 | Your hair so nice meh? I think last time better leh. | M | casual | 你头发有那么好看吗？我倒觉得之前那样更好看。 | zh, no-particle |
| 10 | We are building the app this weekend, can help test or not? | M | casual | 我们这周末要做那个 app，你能帮忙测一下吗？ | zh, keep:app |
| 11 | Hi Mr Tan, could you please send me the updated report by Friday? Thank you. | M | polite | 陈先生您好，麻烦您周五前把最新版的报告发给我，谢谢！ | zh, polite |
| 12 | Let's meet at the kopitiam near my HDB at 7. | S | casual | 我们七点在我家组屋附近的咖啡店见吧。 | zh, no-keep:HDB |
| 13 | Let's meet at the kopitiam near my HDB at 7. | M | casual | 我们七点在我家附近那家咖啡店见吧。 | zh, no-keep:HDB, no-keep:kopitiam |
| 14 | Alamak, I forgot my wallet at home. | M | casual | 哎呀，我把钱包忘在家里了。 | zh, no-keep:alamak |
| 15 | This one cannot lah, the boss sure won't agree. | M | casual | 这个不行啦，老板肯定不会同意的。 | zh, no-particle |
| 16 | The deadline is tomorrow, so please don't anyhow submit. | M | neutral | deadline 就是明天了，请大家别随随便便就交上来。 | zh, keep:deadline |
| 17 | Got meeting at 3, then after that I free already. | M | casual | 三点有个会，开完我就有空了。 | zh, no-keep:meeting |
| 18 | Got meeting at 3, then after that I free already. | S | casual | 三点有meeting，之后我就free了。 | zh, keep:meeting |
| 19 | I very sian today, work until so late. | M | casual | 今天好心累啊，忙到这么晚。 | zh, no-keep:sian |
| 20 | Steady lah bro, you got the job! | M | casual | 厉害啊兄弟，这份工作拿下了！ | zh, no-particle |
| 21 | Eh, you want to makan where? | M | casual | 诶，你想去哪里吃饭？ | zh, no-keep:makan |
| 22 | Siao ah, so expensive! | M | casual | 疯了吧，这么贵！ | zh, no-particle |
| 23 | Sorry for the late reply, I was in a meeting the whole afternoon. | S | neutral | 不好意思这么迟才回，我整个下午都在开meeting。 | zh, keep:meeting |
| 24 | The weather has been really hot lately, so remember to drink more water. | M | neutral | 最近天气真的很热，记得多喝水。 | zh |
| 25 | Sold out already? Then buy tomorrow lor. | M | casual | 卖完了？那就明天再买呗。 | zh, no-particle |
| 26 | I kena fined for parking there, so sian. | M | casual | 我在那儿停车被罚款了，真郁闷。 | zh, no-keep:kena, no-keep:sian |
| 27 | You taking MC tomorrow, is it? | M | casual | 你明天要请病假是吧？ | zh, no-keep:MC |
| 28 | You all go makan never jio me, bo jio! | M | casual | 你们去吃饭都不叫我，太不够意思了吧！ | zh, no-keep:jio, no-keep:makan |
| 29 | Hi Ms Lim, sorry to disturb, can check whether my order already ship out? | S | polite | 林小姐您好，不好意思打扰一下，想请问我的订单已经发货了吗？ | zh, polite |

Rows 17/18 and 23 show that Singapore/Malaysia output keeps more English than Mainland output (ADR-0001).
