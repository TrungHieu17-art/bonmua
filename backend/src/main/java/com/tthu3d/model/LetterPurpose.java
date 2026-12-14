package com.tthu3d.model;

/**
 * Mục đích của một bức thư: "bạn muốn thư gửi cho người cần nó để làm gì?".
 * Đây là NGUỒN DUY NHẤT cho cả ô chọn khi viết thư lẫn các lựa chọn tâm trạng của AI Ông già Noel
 * (xem CompanionService.options()): người đang buồn → AI đọc thư mục COMFORT, v.v.
 */
public enum LetterPurpose {

    ENCOURAGE("Động viên", "Tiếp thêm sức mạnh cho ai đó đang mệt mỏi, áp lực",
            "Mình đang áp lực, mệt mỏi",
            "Mình nghe rồi… dạo này bạn đã gắng sức nhiều lắm. Để mình tìm vài lời tiếp sức cho bạn nhé.",
            "ap luc,met moi,met,stress,deadline,thi cu,kiet suc,nan long,chan nan,qua tai,bat on,lo lang"),

    COMFORT("An ủi", "Ở bên cạnh ai đó đang buồn",
            "Mình đang buồn",
            "Mình ở đây với bạn. Có những ngày buồn thật, và không sao cả. Nghe vài lời nhắn này nhé.",
            "buon,khoc,that vong,chia tay,nho nguoi,dau long,te qua,mat mat,tui than,to het"),

    COMPANY("Bầu bạn", "Trò chuyện cùng ai đó đang cô đơn",
            "Mình thấy cô đơn",
            "Bạn không một mình đâu. Giữa trời đông lạnh này vẫn có nhiều người cũng đang thức như bạn đấy.",
            "co don,mot minh,khong ai,trong rong,lac long,xa nha,nho nha"),

    CELEBRATE("Chia vui", "Mừng cùng ai đó đang hạnh phúc",
            "Mình đang vui",
            "Nghe bạn vui là mình vui lây rồi! Cùng đón thêm vài lời chúc rạng rỡ nhé.",
            "vui,hanh phuc,tuyet voi,phan khoi,thanh cong,duoc diem cao,hao hung,thich qua"),

    GRATITUDE("Biết ơn", "Gửi lời cảm ơn và yêu thương",
            "Mình thấy bình yên, biết ơn",
            "Thật tuyệt khi lòng bạn đang bình yên. Mình có vài lời thương yêu dành cho bạn đây.",
            "biet on,binh yen,cam on,yeu thuong,nhe long,am ap,hai long,thanh than");

    private final String label;
    private final String hint;
    private final String moodLabel;
    private final String fallbackIntro;
    private final String keywords; // đã bỏ dấu, cách nhau dấu phẩy — dùng cho phân loại dự phòng (RuleBasedMood)

    LetterPurpose(String label, String hint, String moodLabel, String fallbackIntro, String keywords) {
        this.label = label;
        this.hint = hint;
        this.moodLabel = moodLabel;
        this.fallbackIntro = fallbackIntro;
        this.keywords = keywords;
    }

    /** Tên ngắn hiển thị ở ô chọn khi viết thư. */
    public String getLabel() {
        return label;
    }

    /** Mô tả phụ dưới tên mục đích. */
    public String getHint() {
        return hint;
    }

    /** Câu bấm chọn tâm trạng tương ứng ở hộp thoại của AI. */
    public String getMoodLabel() {
        return moodLabel;
    }

    /** Lời dẫn của AI khi không gọi được Claude. */
    public String getFallbackIntro() {
        return fallbackIntro;
    }

    public String[] getKeywords() {
        return keywords.split(",");
    }
}
