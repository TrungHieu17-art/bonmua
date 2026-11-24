package com.tthu3d.suite;

import org.junit.platform.suite.api.SelectPackages;
import org.junit.platform.suite.api.Suite;
import org.junit.platform.suite.api.SuiteDisplayName;

/**
 * Bộ test TÍCH HỢP: khởi động toàn bộ ứng dụng với profile "test" (H2 trong bộ nhớ), gọi API qua MockMvc + chuỗi bảo mật thật,
 * và chạy truy vấn JPA thật.   Chạy riêng:  mvn test -Dtest=IntegrationTestSuite
 */
@Suite
@SuiteDisplayName("Integration tests (Spring + H2, profile test)")
@SelectPackages({"com.tthu3d.api", "com.tthu3d.repository"})
public class IntegrationTestSuite {
}
