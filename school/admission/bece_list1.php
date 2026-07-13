<?php
include_once("../connections/connection.php");

	//get current session 
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Monthly Fees Collected</title>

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
                                               		    <td class="ui-corner-top" colspan="6" style="padding:1%;"> BECE CANDIDATES TO BE REGISTED</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">Please Select Class below</td> 
                                                </tr>
      <form name="frm" action="bece_list.php" method="post" target="_blank">
                                                            
        <tr>
          <td colspan="6" class="gred">Select Class&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
            <select name="class" required = "required">
            <option value=""> --- Select Class ---</option>
        <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
											where cid != '19'
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
     </select>
     
     	&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
     Classified Class:
            <select name="classgt1" >
              <option value=""> --- Classified Class ---</option>
              <?php
			
					$classquery= mysql_query("SELECT cfid, clfd from schoolinfo.classified_cls");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
              <option value="<?php  echo $classrow['cfid']; ?>">
                <?php  echo $classrow['clfd']; ?>
                </option>
              <?php
			
					}
			?>
            </select></td> 
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="9%"></td> <td width="40%" align="center">
                  <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                  </td> 
                                                        <td width="51%" colspan="4"></td></tr>
                                                        
          </form>
                
        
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