# Proud Waves

> Hitherto shalt thou come, but no further: and here shall thy proud waves be stayed?
> — Job 38:11

Lay banks of stones across the sea and claim dry land, while the waves try to break through.
There are twelve coasts, from the Salt Sea to Patmos, each with its own shape and verse.

![Proud Waves](screenshot.png)

## How to play

You walk freely on land. Step into the sea and you lay a **bank** behind you. When the bank
meets land again, all the sea that the waves cannot reach becomes dry land. Claim **75%** of
the sea to clear the coast.

You have three lives. You lose one, and the bank in hand, if:

- a wave meets the bank before it is finished,
- you walk into a wave, or
- you cross your own bank.

On land you are always safe. Each coast you clear gives back a life, up to three. Later
coasts have headlands, islands and more waves, up to six.

## Controls

| Keys | Touch | |
|---|---|---|
| Arrows or WASD | arrow buttons, or swipe over the sea | steer; one press keeps you walking |
| P | ❚❚ | pause |
| R | **Start again**, on the pause screen | start again |
| Space or Enter | the buttons shown | start, go on |

## Points

Each cell claimed is one point. The five best scores are kept in the browser with the name you
give, and are on the menu under **High scores**. You can start from any coast you have reached.

## Tips

- Short banks are safe. Long ones claim more, but give the waves longer to find them.
- An island is land too. Reach one and the bank behind you is safe.
- Waves run slantwise and turn back at the shore, so you can see where one is going.

## Running it

Open `index.html` in a browser. There is nothing to build. To run the tests:

```powershell
npx playwright test Xonix/tests/
```

[DESIGN.md](DESIGN.md) explains how the code works.
