package com.tthu3d.suite;

import org.junit.platform.suite.api.SelectPackages;
import org.junit.platform.suite.api.Suite;
import org.junit.platform.suite.api.SuiteDisplayName;

/**
 * Toàn bộ test của backend.   Chạy:  mvn test -Dtest=AllTestsSuite
 * (Lệnh "mvn test" thường đã chạy mọi lớp *Test; các lớp *Suite không bị Surefire chọn mặc định nên không chạy trùng.)
 */
@Suite
@SuiteDisplayName("Tất cả test của backend")
@SelectPackages("com.tthu3d")
public class AllTestsSuite {
}
