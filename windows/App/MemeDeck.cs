// The meme deck: sticker cards that slide in at the right edge of whichever screen your pointer is on,
// stack like a hand of cards (max 3), and fly away after a moment. Never takes focus or clicks.
// Each card is its own click-through, no-activate, top-most window.
using System.Drawing.Drawing2D;

namespace MechForAll;

sealed class MemeDeck
{
    const int CARD_LIFETIME_MS = 2800, MAX_CARDS = 3, FRAME_MS = 15;
    const float EASE = 0.22f;                // fraction of the remaining distance covered per frame
    const float FADE_PER_FRAME = 0.12f;
    const int STACK_STEP = 14, SCREEN_MARGIN = 8, FLY_OFF = 60;

    readonly List<Card> cards = [];          // oldest first; newest on top
    readonly System.Windows.Forms.Timer frame = new() { Interval = FRAME_MS };

    public MemeDeck() => frame.Tick += (_, _) => Step();

    public void Show(string caption, string? imagePath)
    {
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        var card = new Card(caption, LoadImage(imagePath));
        card.Location = new Point(area.Right + FLY_OFF, area.Top + (area.Height - card.Height) / 2);
        card.Area = area;
        cards.Add(card);
        card.Show();
        if (cards.Count(c => !c.Leaving) > MAX_CARDS) cards.First(c => !c.Leaving).Leaving = true;
        var life = new System.Windows.Forms.Timer { Interval = CARD_LIFETIME_MS };
        life.Tick += (_, _) => { life.Dispose(); card.Leaving = true; frame.Start(); };
        life.Start();
        frame.Start();
    }

    /// Reads the file into memory so the moment's file never stays locked; GIFs keep animating.
    static Image? LoadImage(string? path)
    {
        if (path is null) return null;
        try { return Image.FromStream(new MemoryStream(File.ReadAllBytes(path))); }
        catch (Exception e) when (e is IOException or ArgumentException or UnauthorizedAccessException or OutOfMemoryException)
        {
            Log.Warn($"meme image unreadable: {e.Message}");
            return null;
        }
    }

    void Step()
    {
        var live = cards.Where(c => !c.Leaving).ToList();
        bool moving = false;
        for (int i = 0; i < cards.Count; i++)
        {
            var c = cards[i];
            int depth = c.Leaving ? 0 : live.Count - 1 - live.IndexOf(c);
            var target = c.Leaving
                ? new Point(c.Area.Right + FLY_OFF, c.Top - 4)
                : new Point(c.Area.Right - c.Width - SCREEN_MARGIN - STACK_STEP * depth, c.Area.Top + (c.Area.Height - c.Height) / 2 + STACK_STEP * depth);
            int dx = (int)Math.Round((target.X - c.Left) * EASE), dy = (int)Math.Round((target.Y - c.Top) * EASE);
            if (dx == 0 && target.X != c.Left) dx = Math.Sign(target.X - c.Left);
            if (dy == 0 && target.Y != c.Top) dy = Math.Sign(target.Y - c.Top);
            if (dx != 0 || dy != 0) { c.Location = new Point(c.Left + dx, c.Top + dy); moving = true; }
            if (c.Leaving) { c.Opacity = Math.Max(0, c.Opacity - FADE_PER_FRAME); moving = true; }
        }
        foreach (var gone in cards.Where(c => c.Leaving && c.Opacity <= 0).ToArray()) { cards.Remove(gone); gone.Close(); gone.Dispose(); }
        if (!moving) frame.Stop();
    }

    sealed class Card : Form
    {
        static readonly Color INK = Color.FromArgb(0x1e, 0x1b, 0x18), CREAM = Color.FromArgb(0xff, 0xfa, 0xf0), BUTTER = Color.FromArgb(0xf8, 0xe0, 0x8e);
        static readonly Color KEY = Color.FromArgb(255, 0, 255); // transparency key: never drawn on purpose
        const int PAD = 14, SHADOW = 5, RADIUS = 18, BORDER = 3, STICKER_WIDTH = 240, MIN_WIDTH = 200;
        const int MAX_IMAGE_W = 260, MAX_IMAGE_H = 200, MAX_UPSCALE = 2;
        const int IMAGE_CAPTION_PX = 20, STICKER_CAPTION_PX = 30;

        readonly Size body;
        readonly Color fill;
        public Rectangle Area { get; set; }
        public bool Leaving;

        public Card(string caption, Image? image)
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = true;
            BackColor = KEY;
            TransparencyKey = KEY;
            DoubleBuffered = true;
            fill = image is null ? BUTTER : CREAM;

            var font = CaptionFont(image is null ? STICKER_CAPTION_PX : IMAGE_CAPTION_PX);
            var picture = image is null ? Size.Empty : Fitted(image.Size);
            int width = image is null ? STICKER_WIDTH : Math.Max(picture.Width + PAD * 2, MIN_WIDTH);
            int textHeight = TextRenderer.MeasureText(caption, font, new Size(width - PAD * 2, 200), TextFormatFlags.WordBreak | TextFormatFlags.HorizontalCenter).Height;
            body = new Size(width, PAD * 2 + textHeight + (image is null ? 8 : picture.Height + PAD));
            ClientSize = new Size(body.Width + SHADOW, body.Height + SHADOW);

            if (image is not null)
                Controls.Add(new PictureBox { Image = image, SizeMode = PictureBoxSizeMode.Zoom, BackColor = fill, Bounds = new Rectangle((width - picture.Width) / 2, PAD, picture.Width, picture.Height) });
            Controls.Add(new Label
            {
                Text = caption, Font = font, ForeColor = INK, BackColor = fill, TextAlign = ContentAlignment.MiddleCenter, AutoSize = false,
                Bounds = new Rectangle(PAD, body.Height - PAD - textHeight - (image is null ? 4 : 0), width - PAD * 2, textHeight),
            });
        }

        /// Aspect-fit into the card's picture area (small memes may grow up to 2×), same as macOS.
        static Size Fitted(Size s)
        {
            if (s.Width <= 0 || s.Height <= 0) return Size.Empty;
            double scale = Math.Min(Math.Min((double)MAX_IMAGE_W / s.Width, (double)MAX_IMAGE_H / s.Height), MAX_UPSCALE);
            return new Size((int)Math.Round(s.Width * scale), (int)Math.Round(s.Height * scale));
        }

        static Font CaptionFont(int px)
        {
            using var probe = new Font("Segoe UI Black", px, GraphicsUnit.Pixel);
            return probe.Name == "Segoe UI Black" ? new Font("Segoe UI Black", px, GraphicsUnit.Pixel) : new Font("Segoe UI", px, FontStyle.Bold, GraphicsUnit.Pixel);
        }

        protected override bool ShowWithoutActivation => true;

        protected override void Dispose(bool disposing)
        {
            if (disposing)
                foreach (Control c in Controls)
                {
                    if (c is PictureBox p) p.Image?.Dispose();
                    if (c is Label l) l.Font.Dispose(); // only the caption owns its font; others inherit the shared default
                }
            base.Dispose(disposing);
        }

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_TRANSPARENT | Native.WS_EX_LAYERED | Native.WS_EX_TOPMOST;
                return cp;
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.None; // anti-aliased edges would blend with the transparency key into a pink fringe
            using var shadow = Rounded(new Rectangle(SHADOW, SHADOW, body.Width, body.Height));
            using var card = Rounded(new Rectangle(0, 0, body.Width, body.Height));
            using var ink = new SolidBrush(INK);
            using var paper = new SolidBrush(fill);
            using var pen = new Pen(INK, BORDER) { Alignment = PenAlignment.Inset };
            g.FillPath(ink, shadow);
            g.FillPath(paper, card);
            g.DrawPath(pen, card);
        }

        static GraphicsPath Rounded(Rectangle r)
        {
            int d = RADIUS * 2;
            var p = new GraphicsPath();
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d - 1, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d - 1, r.Bottom - d - 1, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d - 1, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }
    }
}
