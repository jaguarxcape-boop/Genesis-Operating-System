<?php
include_once("../connections/connection.php");

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Daily Fees Collected</title>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
   
                                                
                                                
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">TERMY FEES COLLECTION</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select session</td> 
                                                </tr>
      <form name="frm" action ="" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Select session</td> <td colspan="2">
          	<select name="sess" required = "required">
        <option value=""> --- Select Session ---</option>
       <?php
	  
	   	$gt_ses = mysql_query("SELECT session from schoolinfo.academic_year
								ORDER by SESSION desc");
				while($rs_sess = mysql_fetch_array($gt_ses))
				{
	   ?>
       <option value="<?php echo $rs_sess['session']; ?>">  <?php echo $rs_sess['session']; ?></option>
       <?php
				}
	   ?>
       </select> 
       
       &nbsp; &nbsp;&nbsp;&nbsp;&nbsp; Month: &nbsp;
       <select name="month" required = "required">
            	<option value=""> ------ Select Month -------</option>
                <option value="1"> January </option>
                 <option value="2">February </option>
                  <option value="3"> March</option>
                   <option value="4">April </option>
                    <option value="5"> May</option>
                     <option value="6"> June </option>
                      <option value="7"> July </option>
                       <option value="8"> August </option>
                        <option value="9"> September</option>
                         <option value="10"> October</option>
                          <option value="11"> November</option>
                           <option value="12"> December</option>
            
            </select> 
          </td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td>
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td></td></tr>
                                                        
          </form>           
          
          
          <tr>    
          		<td colspan="3"> 
                <?php
				if(isset($_POST['send']))
				{
					$gt_sess = $_POST['sess'];
					
					$fess_date = $_POST['month'];
					
					switch($fess_date)
					{
						case 1: 
						$mt ="January";
						break;
						case 2: 
						$mt ="February";
						break;
						case 3: 
						$mt ="Mach";
						break;
						case 4: 
						$mt ="April";
						break;
						case 5: 
						$mt ="May";
						break;
						case 6: 
						$mt ="June";
						break;
						case 7: 
						$mt ="July";
						break;
						case 8: 
						$mt ="August";
						break;
						case 9: 
						$mt ="September";
						break;
						case 10: 
						$mt ="October";
						break;
						case 11: 
						$mt ="November";
						break;
						case 12: 
						$mt ="December";
						break;
					}
					
					$query = mysql_query("SELECT sum(amount) as amt from schoolacc.fees_pay_tb
											WHERE session = '$gt_sess' AND month(fdate) = '$fess_date'");
					$row = mysql_fetch_array($query);
					
					echo " Total fees collected in ". $gt_sess . " ". $mt. " is ". $row['amt'];
				}
				
		
				
				?>
                </td>
                
             
          
          </tr>
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>